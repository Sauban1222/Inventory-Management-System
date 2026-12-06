import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
  setAuthPersistenceMode,
} from '../lib/firebase';
import { ensureInitialDemoDataOnce } from '../services/seedService';
import { BusinessSettings, UserProfile } from '../types/domain';
import { Permission, roleHasPermission, UserRole } from '../types/rbac';

export const BOOTSTRAP_ADMIN_EMAIL = 'webdeveloper937@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  businessSettings: BusinessSettings | null;
  loading: boolean;
  authError: string | null;
  pendingVerificationEmail: string | null;
  signInWithGoogle: (rememberMe?: boolean) => Promise<void>;
  signInWithEmail: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<void>;
  registerWithEmail: (
    fullName: string,
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  checkEmailVerified: () => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeTimestamp(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [businessSettings, setBusinessSettings] =
    useState<BusinessSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<
    string | null
  >(null);

  const syncUserProfileAndSettings = useCallback(async (user: User) => {
    const userDocRef = doc(db, 'users', user.uid);
    const settingsDocRef = doc(db, 'settings', 'business');

    try {
      const userSnap = await getDoc(userDocRef);
      let resolvedProfile: UserProfile;

      if (!userSnap.exists()) {
        const isBootstrapAdmin =
          user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

        let inviteData: Record<string, unknown> | null = null;
        if (user.email) {
          const inviteId = user.email
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '_');
          try {
            const inviteSnap = await getDoc(doc(db, 'employeeInvites', inviteId));
            if (inviteSnap.exists()) {
              inviteData = inviteSnap.data();
            }
          } catch {
            // No matching invite
          }
        }

        const assignedRole: UserRole = isBootstrapAdmin
          ? 'super_admin'
          : ((inviteData?.role as UserRole) || 'staff');
        const assignedStatus =
          inviteData?.accountStatus === 'inactive' ? 'inactive' : 'active';

        const newProfilePayload = {
          uid: user.uid,
          fullName:
            (inviteData?.fullName as string) ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'NexStock User',
          email: user.email || '',
          phone: (inviteData?.phone as string) || '',
          employeeCode:
            (inviteData?.employeeCode as string) ||
            `NX-${user.uid.slice(0, 6).toUpperCase()}`,
          department:
            (inviteData?.department as string) ||
            (isBootstrapAdmin ? 'Executive Operations' : 'Operations'),
          jobTitle:
            (inviteData?.jobTitle as string) ||
            (isBootstrapAdmin ? 'System Administrator' : 'Operations Staff'),
          role: assignedRole,
          accountStatus: assignedStatus,
          avatarUrl: user.photoURL || '',
          joiningDate:
            (inviteData?.joiningDate as string) ||
            new Date().toISOString().slice(0, 10),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(userDocRef, newProfilePayload);

        resolvedProfile = {
          id: user.uid,
          uid: user.uid,
          fullName: newProfilePayload.fullName,
          email: newProfilePayload.email,
          phone: newProfilePayload.phone,
          employeeCode: newProfilePayload.employeeCode,
          department: newProfilePayload.department,
          jobTitle: newProfilePayload.jobTitle,
          role: assignedRole,
          accountStatus: assignedStatus,
          avatarUrl: newProfilePayload.avatarUrl,
          joiningDate: newProfilePayload.joiningDate,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      } else {
        const data = userSnap.data();
        resolvedProfile = {
          id: userSnap.id,
          uid: data.uid || user.uid,
          fullName: data.fullName || user.displayName || 'NexStock User',
          email: data.email || user.email || '',
          phone: data.phone || '',
          employeeCode: data.employeeCode || '',
          department: data.department || '',
          jobTitle: data.jobTitle || '',
          role: (data.role as UserRole) || 'staff',
          accountStatus:
            data.accountStatus === 'inactive' ? 'inactive' : 'active',
          avatarUrl: data.avatarUrl || user.photoURL || '',
          joiningDate: data.joiningDate || '',
          createdAt: normalizeTimestamp(data.createdAt),
          updatedAt: normalizeTimestamp(data.updatedAt),
        };
      }

      if (resolvedProfile.accountStatus === 'inactive') {
        setAuthError(
          'Your NexStock account is currently deactivated. Please contact your administrator.'
        );
        await firebaseSignOut(auth);
        setProfile(null);
        setBusinessSettings(null);
        return;
      }

      setProfile(resolvedProfile);

      if (resolvedProfile.role === 'super_admin') {
        try {
          const seededNow = await ensureInitialDemoDataOnce({
            uid: user.uid,
            performerName: resolvedProfile.fullName,
            userRole: resolvedProfile.role,
            userEmail: resolvedProfile.email,
          });
          if (seededNow) {
            await queryClient.invalidateQueries();
          }
        } catch (seedErr) {
          console.warn('Initial demo data check skipped:', seedErr);
        }
      }

      try {
        const settingsSnap = await getDoc(settingsDocRef);
        if (settingsSnap.exists()) {
          const s = settingsSnap.data();
          setBusinessSettings({
            id: settingsSnap.id,
            businessName: s.businessName || 'NexStock Enterprise',
            businessEmail: s.businessEmail || resolvedProfile.email,
            phone: s.phone || '',
            address: s.address || '',
            currency: s.currency || 'USD',
            defaultTaxRate: Number(s.defaultTaxRate ?? 0),
            defaultPageSize: Number(s.defaultPageSize ?? 20),
            dateFormat: s.dateFormat || 'MMM dd, yyyy',
            setupCompleted: Boolean(s.setupCompleted),
            updatedAt: normalizeTimestamp(s.updatedAt),
          });
        } else {
          setBusinessSettings({
            id: 'business',
            businessName: 'NexStock Enterprise',
            businessEmail: resolvedProfile.email,
            phone: '',
            address: '',
            currency: 'USD',
            defaultTaxRate: 0,
            defaultPageSize: 20,
            dateFormat: 'MMM dd, yyyy',
            setupCompleted: false,
          });
        }
      } catch {
        setBusinessSettings({
          id: 'business',
          businessName: 'NexStock Enterprise',
          businessEmail: resolvedProfile.email,
          phone: '',
          address: '',
          currency: 'USD',
          defaultTaxRate: 0,
          defaultPageSize: 20,
          dateFormat: 'MMM dd, yyyy',
          setupCompleted: false,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    }
  }, [queryClient]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setLoading(true);
      setAuthError(null);
      setFirebaseUser(user);

      if (user) {
        if (!user.emailVerified) {
          setPendingVerificationEmail(user.email || 'your account email');
          setProfile(null);
          setBusinessSettings(null);
          setLoading(false);
          return;
        }
        setPendingVerificationEmail(null);
        try {
          await syncUserProfileAndSettings(user);
        } catch (err) {
          console.error('Failed to sync profile:', err);
          setAuthError('Unable to load your workspace profile.');
        }
      } else {
        setPendingVerificationEmail(null);
        setProfile(null);
        setBusinessSettings(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, [syncUserProfileAndSettings]);

  const signInWithGoogle = useCallback(async (rememberMe = true) => {
    setAuthError(null);
    await setAuthPersistenceMode(rememberMe);
    await signInWithPopup(auth, googleAuthProvider);
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      setAuthError(null);
      await setAuthPersistenceMode(rememberMe);
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    []
  );

  const registerWithEmail = useCallback(
    async (
      fullName: string,
      email: string,
      password: string,
      rememberMe = true
    ) => {
      setAuthError(null);
      await setAuthPersistenceMode(rememberMe);
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      if (fullName.trim()) {
        await updateProfile(cred.user, { displayName: fullName.trim() });
      }
      await sendEmailVerification(cred.user);
      setPendingVerificationEmail(cred.user.email || email.trim());
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) {
      throw new Error('No active session awaiting verification.');
    }
    await sendEmailVerification(auth.currentUser);
  }, []);

  const checkEmailVerified = useCallback(async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      await auth.currentUser.getIdToken(true);
      setPendingVerificationEmail(null);
      await syncUserProfileAndSettings(auth.currentUser);
      return true;
    }
    return false;
  }, [syncUserProfileAndSettings]);

  const requestPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setPendingVerificationEmail(null);
    setProfile(null);
    setBusinessSettings(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      await syncUserProfileAndSettings(auth.currentUser);
    }
  }, [syncUserProfileAndSettings]);

  const hasPermission = useCallback(
    (permission: Permission) => {
      if (!profile) return false;
      return roleHasPermission(profile.role, permission);
    },
    [profile]
  );

  const hasRole = useCallback(
    (...roles: UserRole[]) => {
      if (!profile) return false;
      return roles.includes(profile.role);
    },
    [profile]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        businessSettings,
        loading,
        authError,
        pendingVerificationEmail,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        checkEmailVerified,
        requestPasswordReset,
        signOut,
        refreshProfile,
        hasPermission,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
