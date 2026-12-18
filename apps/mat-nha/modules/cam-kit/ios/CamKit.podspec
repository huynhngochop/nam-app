Pod::Spec.new do |s|
  s.name           = 'CamKit'
  s.version        = '0.1.0'
  s.summary        = 'Trình phát camera RTSP/HLS của Mắt Nhà (iOS: libVLC vì AVPlayer không phát được RTSP).'
  s.author         = 'Năm App'
  s.homepage       = 'https://github.com/huynhngochop/nam-app'
  s.license        = { :type => 'Proprietary' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # libVLC cho RTSP. Nặng (~25–35 MB mỗi kiến trúc trước khi App Store tách); đo dung lượng IPA trước khi phát hành.
  s.dependency 'MobileVLCKit', '~> 3.6'

  s.source_files = '**/*.swift'
end
