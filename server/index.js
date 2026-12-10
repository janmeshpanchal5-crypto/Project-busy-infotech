import 'dotenv/config'
import express from 'express'
import { createApp } from './app.js'
import { getJwtSecret } from './middleware/auth.middleware.js'

// Fail fast at startup if JWT_SECRET is missing or weak.
getJwtSecret()

const app = createApp()

if (!process.env.VERCEL) {
  const port = process.env.PORT || 5000
  app.listen(port, () => {
    console.log(`API listening on port ${port}`)
  })
}

export { express }
export default app
