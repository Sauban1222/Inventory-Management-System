import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { AppNotification, UserProfile } from '../types/domain';
import { UserRole } from '../types/rbac';

function tsToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export interface EmployeeDirectoryEntry extends UserProfile {
  source: 'active_user' | 'invited';
}

export function emailToInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export async function listEmployeesAndInvites(): Promise<
  EmployeeDirectoryEntry[]
> {
  try {
    const [usersSnap, invitesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'employeeInvites'), limit(200))),
    ]);

    const activeUsers: EmployeeDirectoryEntry[] = usersSnap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        uid: raw.uid || d.id,
        fullName: raw.fullName,
        email: raw.email,
        phone: raw.phone || '',
        employeeCode: raw.employeeCode || '',
        department: raw.department || '',
        jobTitle: raw.jobTitle || '',
        role: raw.role || 'staff',
        accountStatus: raw.accountStatus === 'inactive' ? 'inactive' : 'active',
        avatarUrl: raw.avatarUrl || '',
        joiningDate: raw.joiningDate || '',
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
        source: 'active_user',
      };
    });

    const activeEmails = new Set(
      activeUsers.map((u) => u.email.trim().toLowerCase())
    );

    const pendingInvites: EmployeeDirectoryEntry[] = invitesSnap.docs
      .filter((d) => {
        const email = String(d.data().email || '').trim().toLowerCase();
        return !activeEmails.has(email);
      })
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          uid: d.id,
          fullName: raw.fullName,
          email: raw.email,
          phone: raw.phone || '',
          employeeCode: raw.employeeCode || '',
          department: raw.department || '',
          jobTitle: raw.jobTitle || '',
          role: raw.role || 'staff',
          accountStatus: raw.accountStatus === 'inactive' ? 'inactive' : 'active',
          joiningDate: raw.joiningDate || '',
          createdAt: tsToIso(raw.createdAt),
          updatedAt: tsToIso(raw.updatedAt),
          source: 'invited',
        };
      });

    return [...activeUsers, ...pendingInvites].sort((a, b) =>
      a.fullName.localeCompare(b.fullName)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function inviteEmployee(params: {
  adminUid: string;
  fullName: string;
  email: string;
  phone?: string;
  employeeCode?: string;
  department?: string;
  jobTitle?: string;
  role: UserRole;
  joiningDate?: string;
}): Promise<string> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const inviteId = emailToInviteId(normalizedEmail);
  const inviteRef = doc(db, 'employeeInvites', inviteId);

  try {
    await setDoc(inviteRef, {
      fullName: params.fullName.trim(),
      email: normalizedEmail,
      phone: params.phone?.trim() || '',
      employeeCode:
        params.employeeCode?.trim() ||
        `NX-${inviteId.slice(0, 5).toUpperCase()}`,
      department: params.department?.trim() || 'Operations',
      jobTitle: params.jobTitle?.trim() || 'Team Member',
      role: params.role,
      accountStatus: 'active',
      joiningDate:
        params.joiningDate || new Date().toISOString().slice(0, 10),
      createdBy: params.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(collection(db, 'notifications')), {
      type: 'employee_activity',
      title: `Employee provisioned: ${params.fullName.trim()}`,
      message: `${normalizedEmail} assigned role ${params.role.replace('_', ' ')}.`,
      targetRole: 'super_admin',
      isRead: false,
      relatedEntityId: inviteId,
      createdAt: serverTimestamp(),
    });

    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `employeeInvites/${inviteId}`);
  }
}

export async function updateEmployeeRecord(
  entry: EmployeeDirectoryEntry,
  updates: {
    fullName: string;
    phone?: string;
    employeeCode?: string;
    department?: string;
    jobTitle?: string;
    role: UserRole;
    accountStatus: 'active' | 'inactive';
    joiningDate?: string;
  }
): Promise<void> {
  const collectionName =
    entry.source === 'active_user' ? 'users' : 'employeeInvites';
  try {
    await updateDoc(doc(db, collectionName, entry.id), {
      fullName: updates.fullName.trim(),
      phone: updates.phone?.trim() || '',
      employeeCode: updates.employeeCode?.trim() || '',
      department: updates.department?.trim() || '',
      jobTitle: updates.jobTitle?.trim() || '',
      role: updates.role,
      accountStatus: updates.accountStatus,
      joiningDate: updates.joiningDate || '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${collectionName}/${entry.id}`
    );
  }
}

export async function toggleEmployeeStatus(
  entry: EmployeeDirectoryEntry,
  nextStatus: 'active' | 'inactive'
): Promise<void> {
  const collectionName =
    entry.source === 'active_user' ? 'users' : 'employeeInvites';
  try {
    await updateDoc(doc(db, collectionName, entry.id), {
      accountStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${collectionName}/${entry.id}`
    );
  }
}

// -----------------------------------------------------------------------------
// Notifications
// -----------------------------------------------------------------------------
export async function listNotifications(
  userRole: UserRole
): Promise<AppNotification[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'notifications'),
        orderBy('createdAt', 'desc'),
        limit(100)
      )
    );
    return snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          type: raw.type,
          title: raw.title,
          message: raw.message,
          targetRole: raw.targetRole || 'all',
          isRead: Boolean(raw.isRead),
          relatedEntityId: raw.relatedEntityId || '',
          createdAt: tsToIso(raw.createdAt),
        } as AppNotification;
      })
      .filter((n) => n.targetRole === 'all' || n.targetRole === userRole);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `notifications/${notificationId}`
    );
  }
}

export async function markAllNotificationsRead(
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds.slice(0, 100)) {
      batch.update(doc(db, 'notifications', id), { isRead: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'notifications');
  }
}

export async function removeNotification(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `notifications/${notificationId}`
    );
  }
}
