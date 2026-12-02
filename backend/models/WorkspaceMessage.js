import mongoose from "mongoose";

const workspaceMessageSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    folderPath: {
      type: String,
      default: "",
      trim: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    senderName: {
      type: String,
      required: true,
    },
    senderEmail: {
      type: String,
      default: "",
    },
    senderAvatar: {
      type: String,
      default: "default",
    },
    content: {
      type: String,
      default: "",
      trim: true,
      maxlength: 4000,
    },
    type: {
      type: String,
      enum: ["text", "code", "system"],
      default: "text",
    },
    fileRef: {
      path: { type: String, default: null },
      snippet: { type: String, default: null },
    },
    attachments: [
      {
        kind: { type: String, enum: ["image", "file", "folder"], default: "file" },
        name: { type: String, required: true },
        mimeType: { type: String, default: "application/octet-stream" },
        size: { type: Number, default: 0 },
        dataUrl: { type: String, default: null },
        files: [
          {
            path: String,
            size: Number,
            dataUrl: String,
          },
        ],
      },
    ],
  },
  { timestamps: true }
);

workspaceMessageSchema.index({ workspaceId: 1, folderPath: 1, createdAt: 1 });

export default mongoose.model("WorkspaceMessage", workspaceMessageSchema);
