import { Router } from 'express';
import { submitFranchiseEnquiry } from '../controllers/franchise';

export const franchiseRouter = Router();

// POST /api/v1/franchise/enquiry  — public
franchiseRouter.post('/enquiry', submitFranchiseEnquiry);
