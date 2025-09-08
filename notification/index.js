require('dotenv').config() // ⬅ Load .env

const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const cron = require('node-cron')
const Notification = require('./models/Notification')
const http = require('http')
const { Server } = require('socket.io')


const app = express()
const server = http.createServer(app)
const io = new Server(server, {
    cors: {
        origin: '*',
    },
})

// Use env vars
const PORT = process.env.PORT || 3000
const MONGO_URI = process.env.MONGODB_URI
const CLEANUP_DAYS = parseInt(process.env.CLEANUP_DAYS || '30', 10)
const CLEANUP_CRON = process.env.CLEANUP_CRON || '0 2 * * *' // default: 2AM daily

app.use(cors())
app.use(express.json())

io.on('connection', (socket) => {
    console.log('🔌 Socket.IO client connected:', socket.id)
})

// Connect to MongoDB
mongoose.connect(MONGO_URI, {})

// Routes (same as before)  
app.post('/api/notifications', async (req, res) => {
    const { userId, type, message } = req.body
    try {
        const notification = new Notification({ userId, type, message })
        await notification.save()

        // Emit to all clients (or to specific user)
        io.emit('new-notification', notification)

        res.status(201).json(notification)
    } catch (err) {
        res.status(500).json({ error: 'Failed to create notification' })
    }
})

app.get('/api/notifications/:userId', async (req, res) => {
    try {
        const notifications = await Notification.find({
            userId: req.params.userId,
        }).sort({ createdAt: -1 })

        res.json(notifications)
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch notifications' })
    }
})

app.patch('/api/notifications/:id/read', async (req, res) => {
    try {
        const notification = await Notification.findByIdAndUpdate(
            req.params.id,
            { read: true },
            { new: true }
        )
        res.json(notification)
    } catch (err) {
        res.status(500).json({ error: 'Failed to update notification' })
    }
})

app.delete('/api/notifications/:id', async (req, res) => {
    try {
        await Notification.findByIdAndDelete(req.params.id)
        res.json({ message: 'Deleted' })
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete notification' })
    }
})

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`)
})
