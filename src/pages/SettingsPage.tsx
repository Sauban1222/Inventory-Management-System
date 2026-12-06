import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Database } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { seedSampleWorkspaceData } from '../services/seedService';
import { ROLE_LABELS, PERMISSION_MATRIX } from '../types/rbac';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { PageHeader } from '../components/ui/PageHeader';

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  phone: z.string().trim().max(40).optional(),
});

const businessSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required.').max(140),
  businessEmail: z.string().email('Enter a valid business email.'),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  currency: z.string().min(1).max(10),
  defaultTaxRate: z.number().min(0).max(100),
  defaultPageSize: z.number().int().min(5).max(100),
});

export function SettingsPage() {
  const {
    profile,
    businessSettings,
    hasPermission,
    refreshProfile,
    requestPasswordReset,
    signOut,
  } = useAuth();
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<
    'profile' | 'business' | 'security' | 'preferences'
  >('profile');
  const [sendingReset, setSendingReset] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: profile?.fullName || '',
      phone: profile?.phone || '',
    },
  });

  const businessForm = useForm<z.infer<typeof businessSchema>>({
    resolver: zodResolver(businessSchema),
    defaultValues: {
      businessName: businessSettings?.businessName || 'NexStock Enterprise',
      businessEmail: businessSettings?.businessEmail || profile?.email || '',
      phone: businessSettings?.phone || '',
      address: businessSettings?.address || '',
      currency: businessSettings?.currency || 'USD',
      defaultTaxRate: businessSettings?.defaultTaxRate ?? 0,
      defaultPageSize: businessSettings?.defaultPageSize ?? 20,
    },
  });

  const saveProfile = async (values: z.infer<typeof profileSchema>) => {
    if (!profile) return;
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        fullName: values.fullName,
        phone: values.phone || '',
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      toast.success('Profile updated');
    } catch (error) {
      toast.error('Failed to update profile');
      handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  const saveBusiness = async (values: z.infer<typeof businessSchema>) => {
    try {
      await setDoc(doc(db, 'settings', 'business'), {
        businessName: values.businessName,
        businessEmail: values.businessEmail,
        phone: values.phone || '',
        address: values.address || '',
        currency: values.currency,
        defaultTaxRate: values.defaultTaxRate,
        defaultPageSize: values.defaultPageSize,
        dateFormat: businessSettings?.dateFormat || 'MMM dd, yyyy',
        setupCompleted: true,
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      toast.success('Business settings updated');
    } catch (error) {
      toast.error('Failed to update business settings');
      handleFirestoreError(error, OperationType.WRITE, 'settings/business');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="System Settings"
        description="Manage your account profile, application preferences, and organization configuration."
      />

      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'profile'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          Profile Settings
        </button>
        {hasPermission('settings:business') && (
          <button
            type="button"
            onClick={() => setActiveTab('business')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'business'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Business Settings
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'security'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          Security
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('preferences')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'preferences'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          Appearance
        </button>
      </div>

      {activeTab === 'profile' && (
        <Card>
          <CardHeader
            title="Account Profile"
            description={`Signed in as ${profile?.email} · Role: ${
              profile ? ROLE_LABELS[profile.role] : 'Staff'
            }`}
          />
          <CardContent>
            <form
              onSubmit={profileForm.handleSubmit(saveProfile)}
              className="space-y-4 max-w-lg"
            >
              <Input
                label="Full Name"
                required
                error={profileForm.formState.errors.fullName?.message}
                {...profileForm.register('fullName')}
              />
              <Input
                label="Email Address"
                value={profile?.email || ''}
                disabled
                helperText="Managed by your authentication provider."
              />
              <Input
                label="Phone"
                placeholder="+1 (555) 000-0000"
                error={profileForm.formState.errors.phone?.message}
                {...profileForm.register('phone')}
              />
              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  loading={profileForm.formState.isSubmitting}
                >
                  Save Profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {activeTab === 'business' && hasPermission('settings:business') && (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Business Configuration"
              description="Organization defaults applied across invoices, purchases, and reports."
            />
            <CardContent>
              <form
                onSubmit={businessForm.handleSubmit(saveBusiness)}
                className="space-y-4 max-w-xl"
              >
                <Input
                  label="Business Name"
                  required
                  error={businessForm.formState.errors.businessName?.message}
                  {...businessForm.register('businessName')}
                />
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input
                    label="Business Email"
                    type="email"
                    required
                    error={businessForm.formState.errors.businessEmail?.message}
                    {...businessForm.register('businessEmail')}
                  />
                  <Input
                    label="Phone"
                    error={businessForm.formState.errors.phone?.message}
                    {...businessForm.register('phone')}
                  />
                </div>
                <Input
                  label="Address"
                  error={businessForm.formState.errors.address?.message}
                  {...businessForm.register('address')}
                />
                <div className="grid sm:grid-cols-3 gap-4">
                  <Select
                    label="Currency"
                    required
                    error={businessForm.formState.errors.currency?.message}
                    {...businessForm.register('currency')}
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="CAD">CAD ($)</option>
                    <option value="AUD">AUD ($)</option>
                    <option value="INR">INR (₹)</option>
                  </Select>
                  <Input
                    label="Default Tax (%)"
                    type="number"
                    step="0.01"
                    required
                    error={businessForm.formState.errors.defaultTaxRate?.message}
                    {...businessForm.register('defaultTaxRate', { valueAsNumber: true })}
                  />
                  <Input
                    label="Page Size"
                    type="number"
                    required
                    error={businessForm.formState.errors.defaultPageSize?.message}
                    {...businessForm.register('defaultPageSize', { valueAsNumber: true })}
                  />
                </div>
                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={businessForm.formState.isSubmitting}
                  >
                    Save Business Settings
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Sample Business Dataset"
              description="Populate realistic categories, suppliers, products, customers, purchase orders, invoices, and stock movements."
            />
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Uses deterministic sample IDs so existing records remain intact and duplicates are never created.
              </p>
              <Button
                variant="secondary"
                loading={seeding}
                icon={<Database className="w-4 h-4" />}
                onClick={async () => {
                  if (!profile) return;
                  setSeeding(true);
                  try {
                    const res = await seedSampleWorkspaceData({
                      uid: profile.uid,
                      performerName: profile.fullName,
                      userRole: profile.role,
                      userEmail: profile.email,
                      force: true,
                    });
                    await Promise.all([
                      queryClient.invalidateQueries(),
                      refreshProfile(),
                    ]);
                    if (res.alreadyPopulated) {
                      toast.info('Sample dataset is already loaded in your workspace.');
                    } else {
                      toast.success(
                        `Sample data loaded: ${res.products} products, ${res.purchases} purchases, ${res.sales} invoices.`
                      );
                    }
                  } catch {
                    toast.error('Failed to load sample dataset.');
                  } finally {
                    setSeeding(false);
                  }
                }}
              >
                Load Sample Dataset
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Authentication & Session Security"
              description="Manage password recovery and active session authentication."
            />
            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Password Reset Verification
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Send a secure password reset link to {profile?.email || 'your account email'}.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  loading={sendingReset}
                  disabled={!profile?.email}
                  onClick={async () => {
                    if (!profile?.email) return;
                    setSendingReset(true);
                    try {
                      await requestPasswordReset(profile.email);
                      toast.success(`Password reset link sent to ${profile.email}`);
                    } catch {
                      toast.error('Unable to send password reset email right now.');
                    } finally {
                      setSendingReset(false);
                    }
                  }}
                >
                  Send Password Reset Email
                </Button>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Current Session
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Authenticated role:{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {profile ? ROLE_LABELS[profile.role] : 'Staff'}
                    </span>
                    {profile?.employeeCode ? ` · Code ${profile.employeeCode}` : ''}
                  </p>
                </div>
                <Button variant="danger" size="sm" onClick={() => signOut()}>
                  Sign Out Session
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Assigned Role Permissions"
              description="Active module capabilities granted to your role by workspace RBAC policy."
            />
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {Array.from(
                  PERMISSION_MATRIX[profile?.role ?? 'staff'] ?? []
                ).map((perm) => (
                  <div
                    key={perm}
                    className="px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    {perm}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'preferences' && (
        <Card>
          <CardHeader
            title="Interface Appearance"
            description="Choose your preferred workspace display theme."
          />
          <CardContent className="flex items-center gap-3">
            <Button
              variant={theme === 'light' ? 'primary' : 'secondary'}
              onClick={() => setTheme('light')}
            >
              Light Mode
            </Button>
            <Button
              variant={theme === 'dark' ? 'primary' : 'secondary'}
              onClick={() => setTheme('dark')}
            >
              Dark Mode
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
