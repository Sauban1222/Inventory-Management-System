import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { Building2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { seedSampleWorkspaceData } from '../services/seedService';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { PageHeader } from '../components/ui/PageHeader';

const setupSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required.').max(140),
  businessEmail: z.string().email('Enter a valid business email.'),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  currency: z.string().min(1).max(10),
  defaultTaxRate: z.number().min(0).max(100),
});

type SetupFormValues = z.infer<typeof setupSchema>;

export function SetupWorkspacePage() {
  const { profile, businessSettings, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [includeSampleData, setIncludeSampleData] = useState(true);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SetupFormValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      businessName: businessSettings?.businessName || 'NexStock Enterprise',
      businessEmail:
        businessSettings?.businessEmail || profile?.email || '',
      phone: businessSettings?.phone || '',
      address: businessSettings?.address || '',
      currency: businessSettings?.currency || 'USD',
      defaultTaxRate: businessSettings?.defaultTaxRate ?? 0,
    },
  });

  const onSubmit = async (values: SetupFormValues) => {
    try {
      await setDoc(doc(db, 'settings', 'business'), {
        businessName: values.businessName,
        businessEmail: values.businessEmail,
        phone: values.phone || '',
        address: values.address || '',
        currency: values.currency,
        defaultTaxRate: values.defaultTaxRate,
        defaultPageSize: businessSettings?.defaultPageSize ?? 20,
        dateFormat: businessSettings?.dateFormat ?? 'MMM dd, yyyy',
        setupCompleted: true,
        updatedAt: serverTimestamp(),
      });
      if (includeSampleData && profile) {
        await seedSampleWorkspaceData({
          uid: profile.uid,
          performerName: profile.fullName,
          userRole: profile.role,
          userEmail: profile.email,
        });
      }
      await Promise.all([queryClient.invalidateQueries(), refreshProfile()]);
      toast.success(
        includeSampleData
          ? 'Workspace configured and sample data loaded'
          : 'Workspace configuration saved'
      );
      navigate('/');
    } catch (error) {
      toast.error('Failed to save workspace configuration');
      handleFirestoreError(error, OperationType.WRITE, 'settings/business');
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader
        title="Initial Workspace Setup"
        description="Configure your organization profile, reporting currency, and default tax rate."
      />

      <Card>
        <CardHeader
          title="Organization Details"
          description="Used across PDF invoices, financial reports, and system notifications."
          action={<Building2 className="w-4 h-4 text-slate-400" />}
        />
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="Business Name"
              required
              error={errors.businessName?.message}
              {...register('businessName')}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Business Email"
                type="email"
                required
                error={errors.businessEmail?.message}
                {...register('businessEmail')}
              />
              <Input
                label="Phone Number"
                placeholder="+1 (555) 000-0000"
                error={errors.phone?.message}
                {...register('phone')}
              />
            </div>
            <Input
              label="Business Address"
              placeholder="Street, City, Postal Code"
              error={errors.address?.message}
              {...register('address')}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <Select
                label="Base Currency"
                required
                error={errors.currency?.message}
                {...register('currency')}
              >
                <option value="USD">USD ($) — US Dollar</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="GBP">GBP (£) — British Pound</option>
                <option value="CAD">CAD ($) — Canadian Dollar</option>
                <option value="AUD">AUD ($) — Australian Dollar</option>
                <option value="INR">INR (₹) — Indian Rupee</option>
              </Select>
              <Input
                label="Default Tax Rate (%)"
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                error={errors.defaultTaxRate?.message}
                {...register('defaultTaxRate', { valueAsNumber: true })}
              />
            </div>
            <label className="flex items-start gap-2.5 p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSampleData}
                onChange={(e) => setIncludeSampleData(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300">
                <span className="font-medium text-slate-900 dark:text-slate-100 block">
                  Load sample business dataset
                </span>
                Populate starter categories, suppliers, 8 products, customers, purchase orders, invoices, and stock movements if your catalog is empty.
              </span>
            </label>
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <Button
                variant="secondary"
                onClick={() => navigate('/')}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={isSubmitting}>
                Complete Setup
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
