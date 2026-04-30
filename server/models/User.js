const mongoose = require('mongoose');

/**
 * User schema — currently just a singleton "default" profile.
 * Auth will be layered on top later without touching this schema.
 */
const userSchema = new mongoose.Schema(
  {
    name:     { type: String, required: true, trim: true },
    email:    { type: String, required: true, trim: true, unique: true, lowercase: true },
    role:     { type: String, default: 'default' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
