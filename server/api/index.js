import { createApp } from '../app.js'
import { getJwtSecret } from '../middleware/auth.middleware.js'

getJwtSecret()
const app = createApp()

export default app
