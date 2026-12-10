import { Router } from 'express'
const router = Router()
// TODO: implement authenticated, role-protected program CRUD and membership endpoints.
router.get('/', (_req, res) => res.status(501).json({ message: 'Not implemented yet' }))
export default router
