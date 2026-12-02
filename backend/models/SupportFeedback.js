import mongoose from "mongoose";

const supportFeedbackSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    userName: { type: String, default: "Developer" },
    userEmail: { type: String, required: true, trim: true },
    userPlan: { type: String, default: "free" },
    type: {
      type: String,
      enum: ["support", "feedback"],
      required: true,
      index: true,
    },
    subject: { type: String, trim: true, maxlength: 140, default: "" },
    rating: { type: Number, min: 1, max: 5, default: null },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ["open", "in_progress", "resolved"],
      default: "open",
      index: true,
    },
    adminNote: { type: String, trim: true, maxlength: 1000, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("SupportFeedback", supportFeedbackSchema);
