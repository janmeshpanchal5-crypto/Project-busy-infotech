import { Router } from 'express'
const router = Router()
// TODO: implement registration, login, password hashing and JWT issuance.
router.post('/register', (_req, res) => res.status(501).json({ message: 'Not implemented yet' }))
router.post('/login', (_req, res) => res.status(501).json({ message: 'Not implemented yet' }))
export default router
