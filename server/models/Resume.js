const mongoose = require('mongoose');

/**
 * Resume schema — stores the parsed text content of the uploaded file.
 * One "active" resume is flagged per user so the agent always picks the latest.
 *
 * fileType: 'pdf' | 'docx' | 'md'
 */
const resumeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    filename:   { type: String, required: true },
    fileType:   { type: String, enum: ['pdf', 'docx', 'md'], required: true },
    content:    { type: String, required: true },   // parsed plain-text / markdown
    sizeBytes:  { type: Number },
    isActive:   { type: Boolean, default: true },   // agent always uses the active one
  },
  { timestamps: true }
);

// Before saving a new active resume, deactivate all previous ones for this user
resumeSchema.pre('save', async function () {
  if (this.isNew && this.isActive) {
    await this.constructor.updateMany(
      { user: this.user, _id: { $ne: this._id } },
      { $set: { isActive: false } }
    );
  }
});

module.exports = mongoose.model('Resume', resumeSchema);
