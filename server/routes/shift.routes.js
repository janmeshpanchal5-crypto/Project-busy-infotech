import { Router } from 'express'
const router = Router()
// TODO: implement server-side filtering, pagination, lifecycle, signup and recurring schedule endpoints.
router.get('/', (_req, res) => res.status(501).json({ message: 'Not implemented yet' }))
export default router
