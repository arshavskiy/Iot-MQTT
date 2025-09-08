require('dotenv').config() // ⬅ Load .env

const cron = require('node-cron')
const Notification = require('./models/Notification')

const CLEANUP_DAYS = parseInt(process.env.CLEANUP_DAYS || '30', 10)
const CLEANUP_CRON = process.env.CLEANUP_CRON

// 🧹 Scheduled cleanup job — every day at 2:00 AM
cron.schedule(CLEANUP_CRON, async () => {
    const cutoffDate = new Date(Date.now() - CLEANUP_DAYS * 24 * 60 * 60 * 1000)

    try {
        const result = await Notification.deleteMany({
            read: true,
            createdAt: { $lt: cutoffDate },
        })
        console.log(
            `[CLEANUP] Deleted ${result.deletedCount} read notifications older than ${CLEANUP_DAYS} days`
        )
    } catch (err) {
        console.error('[CLEANUP] Error:', err)
    }
})