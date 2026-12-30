# Run with: ruby apps/field/fastlane/play_promotion_test.rb
require 'minitest/autorun'
require_relative 'play_promotion'

class PlayPromotionTest < Minitest::Test
  def test_tracks_are_fixed
    assert_equal 'internal', PlayPromotion::FROM_TRACK
    assert_equal 'alpha', PlayPromotion::TO_TRACK
  end

  def test_parse_build_accepts_a_positive_number
    assert_equal 2106, PlayPromotion.parse_build('2106')
    assert_equal 2106, PlayPromotion.parse_build(" 2106\n")
    assert_equal 2106, PlayPromotion.parse_build(2106)
  end

  def test_parse_build_refuses_anything_else
    [nil, '', '  ', 'abc', '21a', '-3', '0', '1.65.0', '2106; rm -rf /', '$(id)'].each do |raw|
      assert_raises(PlayPromotion::Refused, "should refuse #{raw.inspect}") { PlayPromotion.parse_build(raw) }
    end
  end

  def test_allows_a_build_on_internal_newer_than_alpha
    assert_nil PlayPromotion.refusal(build: 2120, internal_codes: [2120, 2110], alpha_codes: [2106])
  end

  def test_allows_when_alpha_is_empty
    assert_nil PlayPromotion.refusal(build: 2120, internal_codes: ['2120'], alpha_codes: [])
  end

  def test_refuses_a_build_absent_from_internal
    reason = PlayPromotion.refusal(build: 2121, internal_codes: [2120], alpha_codes: [2106])
    assert_match(/2121/, reason)
    assert_match(/internal/, reason)
  end

  def test_refuses_when_alpha_already_has_this_build
    reason = PlayPromotion.refusal(build: 2120, internal_codes: [2120], alpha_codes: [2120])
    assert_match(/alpha/, reason)
    assert_match(/2120/, reason)
  end

  def test_refuses_when_alpha_has_a_newer_build
    reason = PlayPromotion.refusal(build: 2110, internal_codes: [2120, 2110], alpha_codes: ['2115'])
    assert_match(/2115/, reason)
  end

  def test_check_raises_the_reason
    error = assert_raises(PlayPromotion::Refused) do
      PlayPromotion.check!(build: 1, internal_codes: [2], alpha_codes: [])
    end
    assert_match(/internal/, error.message)
  end

  def test_version_name_finds_the_release_of_this_build
    names = ['1.63.0 (2106)', '1.64.0 (2120)']
    assert_equal '1.64.0 (2120)', PlayPromotion.version_name(build: 2120, release_names: names)
  end

  def test_version_name_does_not_match_a_longer_build
    result = PlayPromotion.version_name(build: 120, release_names: ['1.64.0 (2120)'])
    assert_match(/\Aunknown/, result)
    assert_match(/1\.64\.0 \(2120\)/, result)
  end

  def test_version_name_when_the_track_has_no_release
    assert_equal 'unknown', PlayPromotion.version_name(build: 2120, release_names: [])
  end
end
