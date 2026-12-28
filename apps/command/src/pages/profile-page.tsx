import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { AccountRow, AccountRows, AccountSection } from '@/components/account-section'
import { AnalyticsOptOutSection } from '@/components/analytics-opt-out-section'
import { AuthorizedApplicationsSection } from '@/components/authorized-applications-section'
import { DeleteAccountSection } from '@/components/delete-account-section'
import { FormField } from '@/components/form-field'
import { MyDataRow } from '@/components/my-data-section'
import { PageTitle } from '@/components/page-title'
import { PasswordConfirmForm } from '@/components/password-confirm-form'
import { SessionsSection } from '@/components/sessions-section'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { authClient } from '@/lib/auth-client'
import { authErrorText, settleAuthCall } from '@/lib/auth-error'
import { API_URL } from '@/lib/runtime-config'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { AccountNav, PROFILE_SECTION } from './profile-nav'
import { PasswordRow } from './profile-password'
import { MyPhoneNumberCard } from './profile-phone-number'
import { ProfileCard } from './profile-sections'

const codeSchema = z.object({ code: z.string().min(1) })
type CodeInput = z.infer<typeof codeSchema>

function BackupCodesList({ codes }: { codes: string[] }) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-col gap-2">
			<p className="text-sm font-medium">{t('profile.backupCodesTitle')}</p>
			<p className="text-sm text-muted-foreground">{t('profile.backupCodesHint')}</p>
			<ul className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-3 font-mono text-sm">
				{codes.map((code) => (
					<li key={code}>{code}</li>
				))}
			</ul>
		</div>
	)
}

function EnableTwoFactorFlow({ onEnabled }: { onEnabled: () => void }) {
	const { t } = useTranslation()
	const [step, setStep] = useState<'password' | 'verify'>('password')
	const [totpURI, setTotpURI] = useState<string | null>(null)
	const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
	const [backupCodes, setBackupCodes] = useState<string[]>([])
	const [serverError, setServerError] = useState<string | null>(null)

	const codeForm = useForm<CodeInput>({ resolver: zodResolver(codeSchema) })

	useEffect(() => {
		if (!totpURI) return
		QRCode.toDataURL(totpURI).then(setQrDataUrl)
	}, [totpURI])

	async function onSubmitCode(input: CodeInput) {
		setServerError(null)
		const { error } = await settleAuthCall(authClient.twoFactor.verifyTotp({ code: input.code }))
		if (error) {
			setServerError(authErrorText(error, t, 'auth.twoFactorChallengeInvalidCode'))
			return
		}
		onEnabled()
	}

	if (step === 'password') {
		return (
			<PasswordConfirmForm
				submitLabel={t('profile.twoFactorEnableContinue')}
				onConfirm={async (password) => {
					const { data, error } = await settleAuthCall(authClient.twoFactor.enable({ password }))
					if (error || !data) return authErrorText(error ?? {}, t, 'profile.twoFactorEnableError')
					setTotpURI(data.totpURI)
					setBackupCodes(data.backupCodes)
					setStep('verify')
					return undefined
				}}
			/>
		)
	}

	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm text-muted-foreground">{t('profile.twoFactorScanHint')}</p>
			{qrDataUrl && <img src={qrDataUrl} alt={t('profile.twoFactorQrAlt')} className="size-40" />}
			{totpURI && (
				<p className="break-all font-mono text-xs text-muted-foreground">
					{new URL(totpURI).searchParams.get('secret')}
				</p>
			)}
			<BackupCodesList codes={backupCodes} />
			<form
				className="flex flex-col gap-4"
				onSubmit={codeForm.handleSubmit(onSubmitCode)}
				noValidate
			>
				<FormField
					id="enable-2fa-code"
					label={t('auth.twoFactorChallengeCode')}
					error={
						codeForm.formState.errors.code ? t('auth.twoFactorChallengeCodeRequired') : undefined
					}
				>
					<Input id="enable-2fa-code" autoComplete="one-time-code" {...codeForm.register('code')} />
				</FormField>
				{serverError && (
					<p role="alert" className="text-sm text-destructive">
						{serverError}
					</p>
				)}
				<Button type="submit" disabled={codeForm.formState.isSubmitting} className="w-fit">
					{t('profile.twoFactorEnableConfirm')}
				</Button>
			</form>
		</div>
	)
}

function DisableTwoFactorFlow({
	onDisabled,
	onCancel,
}: { onDisabled: () => void; onCancel: () => void }) {
	const { t } = useTranslation()
	return (
		<PasswordConfirmForm
			submitLabel={t('profile.twoFactorDisableConfirm')}
			destructive
			cancelLabel={t('common.cancel')}
			onCancel={onCancel}
			onConfirm={async (password) => {
				const { error } = await settleAuthCall(authClient.twoFactor.disable({ password }))
				if (error) return authErrorText(error, t, 'profile.twoFactorDisableError')
				onDisabled()
				return undefined
			}}
		/>
	)
}

function RegenerateBackupCodesFlow({ onDone }: { onDone: () => void }) {
	const { t } = useTranslation()
	const [codes, setCodes] = useState<string[] | null>(null)

	if (codes) {
		return (
			<div className="flex flex-col gap-4">
				<BackupCodesList codes={codes} />
				<Button type="button" onClick={onDone} className="w-fit">
					{t('common.confirm')}
				</Button>
			</div>
		)
	}

	return (
		<PasswordConfirmForm
			submitLabel={t('profile.twoFactorRegenerateConfirm')}
			cancelLabel={t('common.cancel')}
			onCancel={onDone}
			onConfirm={async (password) => {
				const { data, error } = await settleAuthCall(
					authClient.twoFactor.generateBackupCodes({ password }),
				)
				if (error || !data) return authErrorText(error ?? {}, t, 'profile.twoFactorEnableError')
				setCodes(data.backupCodes)
				return undefined
			}}
		/>
	)
}

// A row of « Connexion »; the flow it starts opens under it.
function TwoFactorRow({ enabled }: { enabled: boolean }) {
	const { t } = useTranslation()
	const { refetch } = authClient.useSession()
	const [action, setAction] = useState<'none' | 'enable' | 'disable' | 'regenerate'>('none')
	const finish = async () => {
		await refetch()
		setAction('none')
	}

	const controls =
		action !== 'none' ? null : enabled ? (
			<>
				<Button variant="outline" size="sm" onClick={() => setAction('regenerate')}>
					{t('profile.twoFactorRegenerate')}
				</Button>
				<Button variant="destructive" size="sm" onClick={() => setAction('disable')}>
					{t('profile.twoFactorDisable')}
				</Button>
			</>
		) : (
			<Button variant="outline" size="sm" onClick={() => setAction('enable')}>
				{t('profile.twoFactorEnable')}
			</Button>
		)

	return (
		<AccountRow
			label={t('profile.twoFactorTitle')}
			description={enabled ? t('profile.twoFactorEnabledHint') : t('profile.twoFactorRowHint')}
			control={controls}
		>
			{action === 'enable' && <EnableTwoFactorFlow onEnabled={finish} />}
			{action === 'disable' && (
				<DisableTwoFactorFlow onDisabled={finish} onCancel={() => setAction('none')} />
			)}
			{action === 'regenerate' && <RegenerateBackupCodesFlow onDone={() => setAction('none')} />}
		</AccountRow>
	)
}

interface HealthResponse {
	status: string
	sha: string
	builtAt: string
}

// Support-facing build identifiers, not domain data: fetched directly from
// apps/api's /health rather than through a dedicated tRPC procedure (deliberate,
// avoids a second exposure surface for infra/build metadata already served there).
// At the bottom of the page, in one line.
function AboutLine() {
	const { t } = useTranslation()
	const { data: health } = useQuery({
		queryKey: ['health'],
		queryFn: async (): Promise<HealthResponse> => (await fetch(`${API_URL}/health`)).json(),
	})

	const ownSha = import.meta.env.VITE_BUILD_SHA
	const ownBuiltAt = import.meta.env.VITE_BUILT_AT
	const unknown = t('profile.versionUnknown')

	return (
		<p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
			<span className="font-medium">{t('profile.aboutTitle')}</span>
			<span>
				{t('profile.commandVersion', { sha: ownSha ?? unknown, builtAt: ownBuiltAt ?? unknown })}
			</span>
			<span>
				{t('profile.apiVersion', {
					sha: health?.sha ?? unknown,
					builtAt: health?.builtAt ?? unknown,
				})}
			</span>
		</p>
	)
}

export function ProfilePage() {
	const { t } = useTranslation()
	const { data: session } = authClient.useSession()
	const compact = useCompactLayout()

	if (!session) return null
	const { profile, signIn, devices, myData } = PROFILE_SECTION

	return (
		<div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
			<div className="flex flex-col gap-1">
				<PageTitle title={t('profile.title')} />
				<p className="text-sm text-muted-foreground">{session.user.email}</p>
			</div>
			<div className="flex flex-col gap-6 md:flex-row md:gap-10">
				{/* On a phone the sections follow each other, no menu beside them. */}
				{!compact && <AccountNav />}
				<div className="flex min-w-0 flex-1 flex-col gap-7">
					<AccountSection id={profile.id} title={t(profile.labelKey)}>
						<ProfileCard name={session.user.name} image={session.user.image ?? null} />
						<MyPhoneNumberCard />
					</AccountSection>
					<AccountSection id={signIn.id} title={t(signIn.labelKey)}>
						<AccountRows>
							<PasswordRow />
							<TwoFactorRow enabled={!!session.user.twoFactorEnabled} />
						</AccountRows>
						{/* The software acting with this account. */}
						<AuthorizedApplicationsSection />
					</AccountSection>
					<SessionsSection id={devices.id} />
					<AccountSection id={myData.id} title={t(myData.labelKey)}>
						<AccountRows>
							<MyDataRow />
							<AnalyticsOptOutSection />
							{/* Last: not a setting among settings. */}
							<DeleteAccountSection />
						</AccountRows>
					</AccountSection>
					<AboutLine />
				</div>
			</div>
		</div>
	)
}
