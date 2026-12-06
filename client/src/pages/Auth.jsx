import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Eye, EyeSlash, MapPin, Stethoscope, Tray } from '@phosphor-icons/react';
import { motion } from 'framer-motion';
import { api } from '../lib/api.js';
import { homeFor, useAuth } from '../lib/auth.jsx';
import { Field, Spinner } from '../components/ui.jsx';
import LocationPicker from '../components/LocationPicker.jsx';

const phone = z
  .string()
  .optional()
  .refine((v) => !v || /^(\+92|0)3\d{2}[- ]?\d{7}$/.test(v.replace(/\s/g, '')), 'Use a Pakistan mobile number, e.g. +92 300 1234567');

function PasswordInput({ id, register, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} className="field pe-12" {...register} {...rest} />
      <button type="button" className="absolute inset-y-0 end-0 px-3 text-ink-3 hover:text-ink" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeSlash size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

function Shell({ title, sub, children, wide }) {
  return (
    <main className={`mx-auto px-4 py-14 sm:px-6 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <h1 className="text-[40px]">{title}</h1>
      {sub && <p className="mt-2 text-ink-2">{sub}</p>}
      <div className="mt-8">{children}</div>
    </main>
  );
}

export function SignIn() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') })) });
  const onSubmit = async (v) => {
    try {
      const res = await api('/auth/signin', { method: 'POST', body: v });
      signIn(res);
      toast.success(`Welcome back, ${res.user.name.split(' ')[0]}.`);
      nav(params.get('next') || homeFor(res.user), { replace: true });
    } catch (e) {
      toast.error(e.message);
    }
  };
  const e = formState.errors;
  return (
    <Shell title="Sign in" sub="Your scans and doctor replies are saved to your account.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email" error={e.email?.message}>
          <input id="email" type="email" autoComplete="email" className="field" {...register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={e.password?.message}>
          <PasswordInput id="password" autoComplete="current-password" register={register('password')} />
        </Field>
        <button className="btn btn-primary w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Spinner />} Sign in
        </button>
      </form>
      <p className="mt-6 text-sm text-ink-2">
        New here? <Link to="/signup">Create an account</Link> · Doctor? <Link to="/doctor/signin">Sign in to the doctor portal</Link>
      </p>
    </Shell>
  );
}

const DOCTOR_POINTS = [
  [Tray, 'Shared cases, sorted by urgency', 'High-risk reports from patients come to the top of your inbox.'],
  [Stethoscope, 'Review with the full report', 'X-ray viewer with heatmap, findings, symptoms and history in one place.'],
  [MapPin, 'Be found by patients nearby', 'Verified doctors appear on the map patients see after their result.'],
];

const PREVIEW_CASES = [
  ['high', 'Rashid, 58', 'Tuberculosis 91%', '2 min ago'],
  ['moderate', 'Ayesha, 34', 'Tuberculosis 47%', '1 h ago'],
  ['low', 'Imran, 27', 'Tuberculosis 6%', 'Yesterday'],
];

export function DoctorSignIn() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [wrongRole, setWrongRole] = useState(false);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') })) });
  const onSubmit = async (v) => {
    setWrongRole(false);
    try {
      const res = await api('/auth/signin', { method: 'POST', body: { ...v, as: 'doctor' } });
      signIn(res);
      const status = res.user.doctorProfile?.status;
      toast.success(status === 'approved' ? `Welcome back, Dr. ${res.user.name.replace(/^dr\.?\s*/i, '').split(' ')[0]}.` : 'Signed in. Your verification is still pending.');
      nav(params.get('next') || '/doctor', { replace: true });
    } catch (e) {
      if (e.code === 'NOT_A_DOCTOR') setWrongRole(true);
      else toast.error(e.message);
    }
  };
  const e = formState.errors;
  return (
    <main className="mx-auto grid max-w-6xl gap-0 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16">
      <motion.section
        initial={{ opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="rounded-t-[14px] bg-lightbox p-8 text-[#D7DBDE] lg:rounded-s-[14px] lg:rounded-tr-none lg:p-10"
      >
        <p className="font-mono text-xs uppercase tracking-[0.1em] text-[#8A9096]">Doctor portal</p>
        <h1 className="mt-3 text-[34px] text-white sm:text-[40px]">Your second-opinion inbox.</h1>
        <ul className="mt-8 space-y-5">
          {DOCTOR_POINTS.map(([Icon, title, body], i) => (
            <motion.li key={title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.1, duration: 0.3 }} className="flex gap-4">
              <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-lightbox-2 text-[#7FC8AE]">
                <Icon size={20} />
              </span>
              <span>
                <span className="block font-medium text-white">{title}</span>
                <span className="block text-sm text-[#A9B0B6]">{body}</span>
              </span>
            </motion.li>
          ))}
        </ul>
        <div className="mt-10 rounded-[10px] bg-lightbox-2 p-4" aria-hidden>
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8A9096]">Inbox preview</p>
          <ul className="mt-3 divide-y divide-white/5">
            {PREVIEW_CASES.map(([level, who, tb, when], i) => (
              <motion.li key={who} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.12 }} className="flex items-center gap-3 py-2.5 text-sm">
                <span className={`h-2 w-2 rounded-full ${level === 'high' ? 'bg-risk-high' : level === 'moderate' ? 'bg-risk-mid' : 'bg-risk-low'}`} />
                <span className="flex-1 text-white">{who}</span>
                <span className="font-mono text-xs">{tb}</span>
                <span className="w-20 text-end text-xs text-[#8A9096]">{when}</span>
              </motion.li>
            ))}
          </ul>
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="rounded-b-[14px] border border-line bg-surface p-8 lg:rounded-e-[14px] lg:rounded-bl-none lg:p-10"
      >
        <h2 className="text-[28px]">Doctor sign in</h2>
        <p className="mt-2 text-ink-2">Use the email you registered with your PMDC number.</p>
        {wrongRole && (
          <div role="alert" className="mt-6 rounded-[10px] border border-risk-mid/40 bg-risk-mid/10 p-4 text-sm">
            This account is a patient account. <Link to="/signin">Go to the patient sign-in</Link>.
          </div>
        )}
        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
          <Field label="Email" htmlFor="d-email" error={e.email?.message}>
            <input id="d-email" type="email" autoComplete="email" className="field" placeholder="dr.name@clinic.pk" {...register('email')} />
          </Field>
          <Field label="Password" htmlFor="d-password" error={e.password?.message}>
            <PasswordInput id="d-password" autoComplete="current-password" register={register('password')} />
          </Field>
          <button className="btn btn-primary w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting && <Spinner />} Sign in to the doctor portal
          </button>
        </form>
        <div className="mt-8 border-t border-line pt-6 text-sm text-ink-2">
          <p>
            New to SeenaScan? <Link to="/signup/doctor">Register as a doctor</Link>. Accounts go live once an admin verifies your PMDC number.
          </p>
          <p className="mt-3">
            Not a doctor? <Link to="/signin">Patient sign in</Link>
          </p>
        </div>
      </motion.section>
    </main>
  );
}

const patientSchema = z.object({
  name: z.string().min(2, 'Enter your name'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters'),
  phone,
  city: z.string().optional(),
});

export function SignUp() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(patientSchema) });
  const onSubmit = async (v) => {
    try {
      const res = await api('/auth/signup', { method: 'POST', body: v });
      signIn(res);
      toast.success('Account created.');
      nav(params.get('next') || '/app', { replace: true });
    } catch (e) {
      toast.error(e.message);
    }
  };
  const e = formState.errors;
  return (
    <Shell title="Create an account" sub="Save every scan, add family members, and share reports with doctors.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Full name" htmlFor="name" error={e.name?.message}>
          <input id="name" className="field" autoComplete="name" {...register('name')} />
        </Field>
        <Field label="Email" htmlFor="email" error={e.email?.message}>
          <input id="email" type="email" className="field" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={e.password?.message} hint="At least 8 characters.">
          <PasswordInput id="password" autoComplete="new-password" register={register('password')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone (optional)" htmlFor="phone" error={e.phone?.message}>
            <input id="phone" className="field" placeholder="+92 300 1234567" autoComplete="tel" {...register('phone')} />
          </Field>
          <Field label="City" htmlFor="city">
            <input id="city" className="field" autoComplete="address-level2" {...register('city')} />
          </Field>
        </div>
        <button className="btn btn-primary w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Spinner />} Create account
        </button>
      </form>
      <p className="mt-6 text-sm text-ink-2">
        Already have an account? <Link to="/signin">Sign in</Link>
      </p>
    </Shell>
  );
}

const doctorSchema = patientSchema.extend({
  city: z.string().min(2, 'Enter your city'),
  pmdcNumber: z.string().min(3, 'Enter your PMDC registration number'),
  specialty: z.enum(['pulmonologist', 'radiologist', 'general', 'infectious', 'other']),
  clinicName: z.string().min(2, 'Enter the clinic name'),
  clinicAddress: z.string().min(3, 'Enter the clinic address'),
  fee: z.union([z.literal(''), z.coerce.number().min(0)]).optional(),
  whatsapp: z.string().optional(),
});

export function SignUpDoctor() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [loc, setLoc] = useState(null);
  const [locErr, setLocErr] = useState('');
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(doctorSchema), defaultValues: { specialty: 'pulmonologist' } });
  const onSubmit = async (v) => {
    if (!loc) return setLocErr('Pick the clinic location on the map or use your location.');
    try {
      const res = await api('/auth/signup-doctor', { method: 'POST', body: { ...v, fee: v.fee === '' ? undefined : v.fee, lat: loc.lat, lng: loc.lng } });
      signIn(res);
      toast.success('Account created. An admin will verify your PMDC number.');
      nav('/doctor', { replace: true });
    } catch (e) {
      toast.error(e.message);
    }
  };
  const e = formState.errors;
  return (
    <Shell wide title="Join as a doctor" sub="Receive shared X-ray reports, add your opinion, and be found by patients nearby. Accounts are verified against your PMDC number before going live.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="eyebrow mb-3">Account</legend>
          <Field label="Full name" htmlFor="name" error={e.name?.message}>
            <input id="name" className="field" {...register('name')} />
          </Field>
          <Field label="Email" htmlFor="email" error={e.email?.message}>
            <input id="email" type="email" className="field" {...register('email')} />
          </Field>
          <Field label="Password" htmlFor="password" error={e.password?.message}>
            <PasswordInput id="password" autoComplete="new-password" register={register('password')} />
          </Field>
          <Field label="Phone / WhatsApp" htmlFor="phone" error={e.phone?.message}>
            <input id="phone" className="field" placeholder="+92 300 1234567" {...register('phone')} />
          </Field>
        </fieldset>
        <fieldset className="grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
          <legend className="eyebrow mb-3">Practice</legend>
          <Field label="PMDC registration number" htmlFor="pmdc" error={e.pmdcNumber?.message}>
            <input id="pmdc" className="field font-mono" {...register('pmdcNumber')} />
          </Field>
          <Field label="Specialty" htmlFor="specialty">
            <select id="specialty" className="field" {...register('specialty')}>
              <option value="pulmonologist">Pulmonologist / Chest specialist</option>
              <option value="radiologist">Radiologist</option>
              <option value="general">General physician</option>
              <option value="infectious">Infectious disease</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Clinic name" htmlFor="clinicName" error={e.clinicName?.message}>
            <input id="clinicName" className="field" {...register('clinicName')} />
          </Field>
          <Field label="City" htmlFor="city" error={e.city?.message}>
            <input id="city" className="field" {...register('city')} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Clinic address" htmlFor="clinicAddress" error={e.clinicAddress?.message}>
              <input id="clinicAddress" className="field" {...register('clinicAddress')} />
            </Field>
          </div>
          <Field label="Consultation fee in PKR (optional)" htmlFor="fee" error={e.fee?.message}>
            <input id="fee" inputMode="numeric" className="field font-mono" {...register('fee')} />
          </Field>
        </fieldset>
        <fieldset className="border-t border-line pt-6">
          <legend className="eyebrow mb-3">Clinic location</legend>
          <LocationPicker value={loc} onChange={(v) => { setLoc(v); setLocErr(''); }} />
          {locErr && <p className="mt-2 text-sm text-risk-high">{locErr}</p>}
        </fieldset>
        <button className="btn btn-primary" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Spinner />} Create doctor account
        </button>
      </form>
      <p className="mt-6 text-sm text-ink-2">
        Already registered? <Link to="/doctor/signin">Doctor sign in</Link>
      </p>
    </Shell>
  );
}

