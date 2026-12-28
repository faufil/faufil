# Run with: ruby apps/field/fastlane/sentry_dsn_test.rb
require 'minitest/autorun'
require 'tmpdir'
require_relative 'sentry_dsn'

class SentryDsnTest < Minitest::Test
  def with_app_root(file_content = nil)
    Dir.mktmpdir do |dir|
      File.write(File.join(dir, SentryDsn::LOCAL_FILE), file_content) unless file_content.nil?
      yield dir
    end
  end

  def test_absent_without_env_nor_file
    with_app_root { |root| refute SentryDsn.present?(env: {}, app_root: root) }
  end

  def test_present_from_env
    with_app_root do |root|
      assert SentryDsn.present?(env: { 'NAVIS_SENTRY_DSN' => 'https://k@o1.ingest.sentry.io/1' }, app_root: root)
    end
  end

  def test_blank_env_counts_as_absent
    with_app_root { |root| refute SentryDsn.present?(env: { 'NAVIS_SENTRY_DSN' => "  \n" }, app_root: root) }
  end

  def test_present_from_local_file
    with_app_root("https://k@o1.ingest.sentry.io/1\n") do |root|
      assert SentryDsn.present?(env: {}, app_root: root)
    end
  end

  def test_empty_local_file_counts_as_absent
    with_app_root('') { |root| refute SentryDsn.present?(env: {}, app_root: root) }
    with_app_root(" \n\n") { |root| refute SentryDsn.present?(env: {}, app_root: root) }
  end

  def test_blank_env_falls_back_to_file
    with_app_root('https://k@o1.ingest.sentry.io/1') do |root|
      assert SentryDsn.present?(env: { 'NAVIS_SENTRY_DSN' => '' }, app_root: root)
    end
  end
end
