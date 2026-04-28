import admin from 'firebase-admin';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
    const projectId = process.env.GOOGLE_CLOUD_PROJECT || firebaseConfig.projectId;
    console.log(`[Backend] Initializing Firebase Admin for project: ${projectId}`);
    
    try {
        admin.initializeApp({
            projectId: projectId
        });
    } catch (e) {
        console.error("[Backend] initializeApp error:", e);
        // Fallback to default init if explicit projectId fails
        if (admin.apps.length === 0) {
            admin.initializeApp();
        }
    }
}

const app = admin.app();
export const auth = getAuth(app);

// Use getFirestore from modular SDK with the specific database ID
const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
const currentProjectId = app.options.projectId || process.env.GOOGLE_CLOUD_PROJECT || firebaseConfig.projectId;

console.log(`[Backend] Initializing Firestore. Project: ${currentProjectId}, Database: ${dbId}`);

// Explicitly ensure we use the correct database
export const db = (dbId && dbId !== '(default)') 
    ? getFirestore(app, dbId) 
    : getFirestore(app);

// Connectivity check with more details and explicit collection reference test
async function checkConnectivity() {
    try {
        console.log(`[Backend] Testing Firestore connectivity for database: ${dbId}...`);
        const testSnap = await db.collection('users').limit(1).get();
        console.log(`[Backend] Firestore initial test success. Found ${testSnap.size} users.`);
    } catch (err: any) {
        console.error(`[Backend] Firestore initial test FAILED (Proj: ${currentProjectId}, DB: ${dbId}):`, err.message);
        console.error(`[Backend] Full Error:`, JSON.stringify(err));
        if (err.message.includes('PERMISSION_DENIED')) {
            console.error("[Backend] CRITICAL: Service account lacks permissions for this database ID.");
            console.error("[Backend] Action Required: Ensure the service account has 'Cloud Datastore User' role on the project.");
        }
    }
}

checkConnectivity();

