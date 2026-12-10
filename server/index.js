import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import authRoutes from './routes/auth.routes.js'
import programRoutes from './routes/program.routes.js'
import shiftRoutes from './routes/shift.routes.js'

const app = express()
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }))
app.use(express.json())

app.get('/', (_req, res) => res.json({ message: 'Volunteer Scheduling API is running' }))
app.get('/api/health', (_req, res) => res.json({ success: true }))
app.use('/api/auth', authRoutes)
app.use('/api/programs', programRoutes)
app.use('/api/shifts', shiftRoutes)

const port = process.env.PORT || 5000
app.listen(port, () => console.log(`API listening on port ${port}`))
