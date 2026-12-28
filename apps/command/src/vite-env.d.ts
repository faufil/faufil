/// <reference types="vite/client" />

interface ImportMetaEnv {
	readonly VITE_API_URL: string
	// Only set in the built Docker image (Dockerfile build-args, deploy.yml);
	// undefined in local dev, where there's no single deploy run to report.
	readonly VITE_BUILD_SHA?: string
	readonly VITE_BUILT_AT?: string
}

interface ImportMeta {
	readonly env: ImportMetaEnv
}
