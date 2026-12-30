# Rules for moving a build from the Play internal test to the closed test
# (`alpha`), without any network call: the `android_promote_alpha` lane reads
# both tracks, then asks here whether it may publish.
#
# The two tracks are constants, never parameters: this path must not be able to
# reach `beta` or `production`.
module PlayPromotion
  FROM_TRACK = 'internal'
  TO_TRACK = 'alpha'

  class Refused < StandardError; end

  # The build number typed by the operator, as an Integer. Digits only: the
  # value is never pasted into a command, but it is refused early anyway.
  def self.parse_build(raw)
    text = raw.to_s.strip
    raise Refused, "Build number must be a positive number, got #{raw.inspect}." unless text.match?(/\A[0-9]+\z/)

    build = text.to_i
    raise Refused, 'Build number must be a positive number, got 0.' if build.zero?

    build
  end

  # Why the promotion must not happen, or nil when it may. Track version codes
  # come from Play as strings or numbers.
  def self.refusal(build:, internal_codes:, alpha_codes:)
    internal = internal_codes.map(&:to_i)
    alpha = alpha_codes.map(&:to_i)

    unless internal.include?(build)
      listed = internal.empty? ? 'none' : internal.sort.join(', ')
      return "Build #{build} is not on the #{FROM_TRACK} track (builds there: #{listed})."
    end

    newest = alpha.max
    if newest && newest >= build
      return "The #{TO_TRACK} track already has build #{newest}, not older than #{build}."
    end

    nil
  end

  # The name of the internal release that carries this build. `android_play`
  # names each release "<version> (<build>)", e.g. "1.64.0 (2120)". A release
  # named by hand in Play Console may not follow it: then the names are listed
  # as they are, so the summary still says what the track holds.
  def self.version_name(build:, release_names:)
    names = release_names.map(&:to_s)
    match = names.find { |name| name.match?(/\(#{build}\)\s*\z/) }
    return match if match

    names.empty? ? 'unknown' : "unknown (#{FROM_TRACK} releases: #{names.join(', ')})"
  end

  def self.check!(**tracks)
    reason = refusal(**tracks)
    raise Refused, reason if reason
  end
end
