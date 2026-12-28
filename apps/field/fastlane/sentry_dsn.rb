# Does the store build have a Sentry DSN? Same resolution as
# apps/field/sentry-dsn.js (what Metro inlines): NAVIS_SENTRY_DSN, then the
# gitignored apps/field/sentry-dsn.local, both trimmed; blank counts as absent.
# Only answers yes or no: the value itself is never returned, so never printed.
module SentryDsn
  LOCAL_FILE = 'sentry-dsn.local'

  def self.present?(env: ENV, app_root:)
    return true unless env['NAVIS_SENTRY_DSN'].to_s.strip.empty?

    path = File.join(app_root, LOCAL_FILE)
    File.file?(path) && !File.read(path).strip.empty?
  end
end
