# Generates the film's voice lines with Windows' built-in voices (free, offline).
# Swap any file in web/public/film/ for a real recording with the same name to replace it.
Add-Type -AssemblyName System.Speech
$out = Join-Path $PSScriptRoot '..\web\public\film'
New-Item -ItemType Directory -Force $out | Out-Null
$lines = @(
  @{ file = 'v-ask-nova.wav';   voice = 'Microsoft Zira Desktop';  pitch = '+0%';  rate = '+0%'; text = 'Hey Nova, can you hop on the standup at ten?' },
  @{ file = 'v-nova-omw.wav';   voice = 'Microsoft Hazel Desktop'; pitch = '+12%'; rate = '+5%'; text = 'On my way.' },
  @{ file = 'v-ask-ledger.wav'; voice = 'Microsoft Zira Desktop';  pitch = '+0%';  rate = '+0%'; text = 'Can you send the pitch deck to our retail partner?' },
  @{ file = 'v-ledger-flag.wav';voice = 'Microsoft Hazel Desktop'; pitch = '+8%';  rate = '+22%'; text = 'Sure. Heads up, slide four shows our margins. Want me to send it without that one?' },
  @{ file = 'v-good-call.wav';  voice = 'Microsoft Zira Desktop';  pitch = '+0%';  rate = '+0%'; text = 'Good call, yes.' }
)
foreach ($l in $lines) {
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(48000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
  $s.SetOutputToWaveFile((Join-Path $out $l.file), $fmt)
  $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='$($l.voice)'><prosody pitch='$($l.pitch)' rate='$($l.rate)'>$($l.text)</prosody></voice></speak>"
  $s.SpeakSsml($ssml)
  $s.Dispose()
  "{0}  {1:N1}s" -f $l.file, (((Get-Item (Join-Path $out $l.file)).Length - 44) / 96000)
}
