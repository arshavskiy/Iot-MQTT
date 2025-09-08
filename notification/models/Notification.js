// models/Notification.js
const mongoose = require('mongoose')

const notificationSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    type: { type: String, required: true }, // e.g., 'comment', 'message', 'alert'
    message: { type: String, required: true },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
})

module.exports = mongoose.model('Notification', notificationSchema)
