import { firebaseProjectConfig } from '../config/firebaseAdmin.ts';
import { UserRole } from '../types/index.ts';

interface FirestoreStringValue {
  stringValue?: string;
}

interface FirestoreDocumentResponse {
  fields?: {
    role?: FirestoreStringValue;
    accountStatus?: FirestoreStringValue;
    fullName?: FirestoreStringValue;
  };
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set([
  'super_admin',
  'manager',
  'staff',
]);

/**
 * Fetches the authenticated user's authoritative role from Firestore using
 * the caller's own verified Firebase ID token so Firestore Security Rules apply.
 */
export async function resolveUserProfileFromFirestore(
  uid: string,
  idToken: string
): Promise<{
  role: UserRole;
  accountStatus: 'active' | 'inactive';
  fullName: string | null;
}> {
  const { projectId, firestoreDatabaseId } = firebaseProjectConfig;
  const encodedDb = encodeURIComponent(firestoreDatabaseId);
  const encodedUid = encodeURIComponent(uid);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodedDb}/documents/users/${encodedUid}`;

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (!response.ok) {
      return { role: 'staff', accountStatus: 'active', fullName: null };
    }

    const doc = (await response.json()) as FirestoreDocumentResponse;
    const rawRole = doc.fields?.role?.stringValue as UserRole | undefined;
    const rawStatus = doc.fields?.accountStatus?.stringValue;
    const role: UserRole = rawRole && VALID_ROLES.has(rawRole) ? rawRole : 'staff';
    const accountStatus = rawStatus === 'inactive' ? 'inactive' : 'active';
    const fullName = doc.fields?.fullName?.stringValue ?? null;

    return { role, accountStatus, fullName };
  } catch {
    return { role: 'staff', accountStatus: 'active', fullName: null };
  }
}
