Pod::Spec.new do |s|
  s.name           = 'TulmiPaste'
  s.version        = '1.0.0'
  s.summary        = 'Lets a chat box take a picture through its own Paste.'
  s.description    = 'The system Paste in a text box that takes pictures hands a copied picture to the app as a file.'
  s.author         = ''
  s.homepage       = 'https://github.com/CHEDFOX/tulmi'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
