const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const httpError = require("../utils/httpError");

function paginationFrom(query) {
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

exports.getMyNotifications = async (req, res, next) => {
  try {
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { recipientId: req.user._id };
    if (req.query.unreadOnly === "true") filter.readAt = null;
    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .populate("actorId", "fullName profile.avatarUrl")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ recipientId: req.user._id, readAt: null }),
    ]);

    return res.status(200).json({
      success: true,
      notifications,
      unreadCount,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

exports.getUnreadCount = async (req, res, next) => {
  try {
    const unreadCount = await Notification.countDocuments({ recipientId: req.user._id, readAt: null });
    return res.status(200).json({ success: true, unreadCount });
  } catch (error) {
    return next(error);
  }
};

exports.markNotificationRead = async (req, res, next) => {
  try {
    const { notificationId } = req.params;
    if (!mongoose.isValidObjectId(notificationId)) throw httpError(400, "Invalid notification ID");
    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, recipientId: req.user._id },
      { $set: { readAt: new Date() } },
      { new: true }
    ).populate("actorId", "fullName profile.avatarUrl");

    if (!notification) throw httpError(404, "Notification not found");
    return res.status(200).json({ success: true, message: "Notification marked as read", notification });
  } catch (error) {
    return next(error);
  }
};

exports.markAllNotificationsRead = async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { recipientId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    return next(error);
  }
};
