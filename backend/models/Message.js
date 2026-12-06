const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 5000 },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

messageSchema.index({ conversationId:  1, createdAt: -1 });

module.exports = mongoose.model("Message", messageSchema);
