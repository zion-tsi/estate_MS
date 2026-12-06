const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Inquiry = require("../models/Inquiry");
const { createNotifications } = require("../utils/notificationService");
const httpError = require("../utils/httpError");
const {
  buildInquiryConversationContext,
  buildDealConversationContext,
  assertConversationParticipant,
} = require("../utils/messagingAccess");

function paginationFrom(query) {
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 30, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

function populateConversation(query) {
  return query
    .populate("participants.userId", "fullName email profile.avatarUrl")
    .populate("listingId", "listingNumber title listingType price currency status")
    .populate("propertyId", "propertyCode propertyName propertyType address")
    .populate("inquiryId", "inquiryNumber status customerName")
    .populate("dealId", "dealNumber status agreedAmount currency listingType");
}

async function createOrGetConversation({ conversationKey, type, subject, participants, refs, createdBy }) {
  const existing = await Conversation.findOne({ conversationKey });
  if (existing) return { conversation: existing, alreadyExists: true };

  try {
    const conversation = await Conversation.create({
      conversationKey,
      type,
      subject: subject || "",
      participants,
      ...refs,
      createdBy,
    });
    return { conversation, alreadyExists: false };
  } catch (error) {
    if (error && error.code === 11000) {
      const concurrent = await Conversation.findOne({ conversationKey });
      if (concurrent) return { conversation: concurrent, alreadyExists: true };
    }
    throw error;
  }
}

exports.createFromInquiry = async (req, res, next) => {
  try {
    const { inquiryId } = req.params;
    if (!mongoose.isValidObjectId(inquiryId)) throw httpError(400, "Invalid inquiry ID");

    const inquiry = await Inquiry.findById(inquiryId);
    if (!inquiry) throw httpError(404, "Inquiry not found");
    const context = await buildInquiryConversationContext(req.user, inquiry);

    const result = await createOrGetConversation({
      conversationKey: `inquiry:${inquiry._id}`,
      type: "inquiry",
      subject: `Property inquiry ${inquiry.inquiryNumber}`,
      participants: context.participants,
      refs: {
        listingId: context.listing._id,
        propertyId: context.property._id,
        inquiryId: inquiry._id,
        agencyId: context.agencyId,
      },
      createdBy: req.user._id,
    });

    const conversation = await populateConversation(Conversation.findById(result.conversation._id));
    return res.status(result.alreadyExists ? 200 : 201).json({
      success: true,
      message: result.alreadyExists ? "Conversation already exists" : "Conversation created",
      alreadyExists: result.alreadyExists,
      conversation,
    });
  } catch (error) {
    return next(error);
  }
};

exports.createFromDeal = async (req, res, next) => {
  try {
    const { dealId } = req.params;
    if (!mongoose.isValidObjectId(dealId)) throw httpError(400, "Invalid deal ID");
    const context = await buildDealConversationContext(req.user, dealId);

    const result = await createOrGetConversation({
      conversationKey: `deal:${context.deal._id}`,
      type: "deal",
      subject: `Transaction ${context.deal.dealNumber}`,
      participants: context.participants,
      refs: {
        listingId: context.listing._id,
        propertyId: context.property._id,
        dealId: context.deal._id,
        agencyId: context.deal.agencyId || null,
      },
      createdBy: req.user._id,
    });

    const conversation = await populateConversation(Conversation.findById(result.conversation._id));
    return res.status(result.alreadyExists ? 200 : 201).json({
      success: true,
      message: result.alreadyExists ? "Conversation already exists" : "Conversation created",
      alreadyExists: result.alreadyExists,
      conversation,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMyConversations = async (req, res, next) => {
  try {
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { "participants.userId": req.user._id };
    if (req.query.status) {
      if (!["active", "closed"].includes(req.query.status)) throw httpError(400, "status must be active or closed");
      filter.status = req.query.status;
    } else {
      filter.status = "active";
    }

    const [conversations, total] = await Promise.all([
      populateConversation(Conversation.find(filter))
        .sort({ lastMessageAt: -1, updatedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Conversation.countDocuments(filter),
    ]);

    const results = await Promise.all(conversations.map(async (conversation) => {
      const participant = conversation.participants.find(
        (item) => String(item.userId && item.userId._id ? item.userId._id : item.userId) === String(req.user._id)
      );
      const messageFilter = {
        conversationId: conversation._id,
        senderId: { $ne: req.user._id },
      };
      if (participant && participant.lastReadAt) messageFilter.createdAt = { $gt: participant.lastReadAt };
      const unreadCount = await Message.countDocuments(messageFilter);
      return { ...conversation.toObject(), unreadCount };
    }));

    return res.status(200).json({
      success: true,
      conversations: results,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMessages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) throw httpError(400, "Invalid conversation ID");
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) throw httpError(404, "Conversation not found");
    assertConversationParticipant(req.user, conversation);

    const { page, limit, skip } = paginationFrom(req.query);
    const [messages, total] = await Promise.all([
      Message.find({ conversationId })
        .populate("senderId", "fullName profile.avatarUrl")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Message.countDocuments({ conversationId }),
    ]);

    return res.status(200).json({
      success: true,
      conversationId,
      messages: messages.reverse(),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

exports.sendMessage = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) throw httpError(400, "Invalid conversation ID");
    const text = typeof (req.body && req.body.body) === "string" ? req.body.body.trim() : "";
    if (!text || text.length > 5000) throw httpError(400, "Message body must contain between 1 and 5000 characters");

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) throw httpError(404, "Conversation not found");
    assertConversationParticipant(req.user, conversation);
    if (conversation.status !== "active") throw httpError(409, "This conversation is closed");

    const message = await Message.create({
      conversationId: conversation._id,
      senderId: req.user._id,
      body: text,
    });

    const now = new Date();
    conversation.lastMessageAt = now;
    conversation.lastMessagePreview = text.length > 180 ? `${text.slice(0, 177)}...` : text;
    conversation.lastMessageSenderId = req.user._id;
    const senderParticipant = conversation.participants.find(
      (item) => String(item.userId) === String(req.user._id)
    );
    if (senderParticipant) senderParticipant.lastReadAt = now;
    await conversation.save();

    const recipientIds = conversation.participants
      .map((item) => String(item.userId))
      .filter((id) => id !== String(req.user._id));

    try {
      await createNotifications({
        recipientIds,
        actorId: req.user._id,
        type: "message_received",
        title: `New message from ${req.user.fullName}`,
        body: text.length > 220 ? `${text.slice(0, 217)}...` : text,
        resourceType: "conversation",
        resourceId: conversation._id,
        data: { conversationId: String(conversation._id), messageId: String(message._id) },
      });
    } catch (notificationError) {
      // The message is already saved; notification failure should not make the
      // client retry and accidentally send the same message twice.
      console.error("Message notification creation failed:", notificationError.message);
    }

    await message.populate("senderId", "fullName profile.avatarUrl");
    return res.status(201).json({ success: true, message: "Message sent", data: message });
  } catch (error) {
    return next(error);
  }
};

exports.markConversationRead = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) throw httpError(400, "Invalid conversation ID");
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) throw httpError(404, "Conversation not found");
    assertConversationParticipant(req.user, conversation);

    const now = new Date();
    const participant = conversation.participants.find((item) => String(item.userId) === String(req.user._id));
    participant.lastReadAt = now;
    await conversation.save();

    const Notification = require("../models/Notification");
    await Notification.updateMany(
      {
        recipientId: req.user._id,
        resourceType: "conversation",
        resourceId: conversation._id,
        readAt: null,
      },
      { $set: { readAt: now } }
    );

    return res.status(200).json({ success: true, message: "Conversation marked as read", lastReadAt: now });
  } catch (error) {
    return next(error);
  }
};
