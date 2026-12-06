const mongoose = require("mongoose");
const Notification = require("../models/Notification");

/**
 * Create one or more in-app notifications. This helper can also be called by
 * inquiry, viewing, offer, deal, and contract controllers in a later integration pass.
 */
async function createNotifications({
  recipientIds,
  actorId = null,
  type = "system",
  title,
  body,
  resourceType = "system",
  resourceId = null,
  data = {},
}) {
  const uniqueRecipients = [...new Set((recipientIds || []).map(String))]
    .filter((id) => mongoose.isValidObjectId(id));

  if (!uniqueRecipients.length) return [];
  if (!title || !body) throw new Error("Notification title and body are required");

  const documents = uniqueRecipients.map((recipientId) => ({
    recipientId,
    actorId: actorId && mongoose.isValidObjectId(String(actorId)) ? actorId : null,
    type,
    title: String(title).slice(0, 160),
    body: String(body).slice(0, 1000),
    resourceType,
    resourceId: resourceId && mongoose.isValidObjectId(String(resourceId)) ? resourceId : null,
    data,
  }));

  return Notification.insertMany(documents, { ordered: false });
}

module.exports = { createNotifications };
