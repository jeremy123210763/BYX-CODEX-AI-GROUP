import express from 'express';
type Request = express.Request;
type Response = express.Response;
type NextFunction = express.NextFunction;
import * as admin from 'firebase-admin';
import { auth } from './firebaseAdmin.ts';

export interface AuthRequest extends Request {
    user?: admin.auth.DecodedIdToken;
    userData?: any;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        console.warn("[Backend] requireAuth: Missing or invalid Authorization header");
        return res.status(401).json({ error: 'Unauthorized: Missing or invalid token' });
    }

    const token = authHeader.split('Bearer ')[1];
    try {
        const decodedToken = await auth.verifyIdToken(token);
        req.user = decodedToken;
        
        // Check for hardcoded admin email or look at DB
        const isAdminEmail = decodedToken.email === 'pengyinxun@gmail.com';
        req.userData = { role: isAdminEmail ? 'admin' : 'user' }; 

        next();
    } catch (error: any) {
        console.error("[Backend] Auth error:", error.message, "Code:", error.code);
        // Provide more descriptive error to help the user understand it's a token thing
        return res.status(401).json({ 
            error: 'Unauthorized: Token validation failed', 
            details: error.message,
            code: error.code
        });
    }
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
    // Expected to be called AFTER requireAuth
    if (!req.user || !req.userData) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    
    if (req.userData.role !== 'admin' && req.user.email !== 'pengyinxun@gmail.com') {
        return res.status(403).json({ error: 'Forbidden: Admin access required' });
    }
    
    next();
};
