# Erode Entrepreneurs Forum: scroll story

Sunrise to night, starting and ending on the Cauvery at Bhavani.

## Stills (Dec 2026), 2848x1600, in `keyframes/`

| # | Scene | Light | Headline (draft) | Source |
|---|---|---|---|---|
| K1 | Cauvery at Bhavani, bypass bridge | Sunrise | Where the rivers meet. | Higgsfield, Seedream 5.0 lite |
| K2 | Turmeric yard | Morning gold | The city that trades in gold. | same |
| K3 | Bhavani Jamakkalam loom | Warm afternoon | Woven by hand. Known by name. | same |
| K4 | Gobichettipalayam paddy fields | Sunset | Rooted here. Growing everywhere. | same |
| K5 | Textile market, handshake | Night | Business, on a handshake. | same |
| K6 | Sangameswarar Temple, Kooduthurai | Night, lamps | Come together. Grow together. | Gemini, 1344x756 upscaled, corner mark patched |

## Video: 5 Gemini clips, first picture to second picture

Save as `clips/clip1.mp4` to `clip5.mp4`. They are then joined, the sound is removed, and `scripts/story.py` is run.

### Clip 1 (K1 to K2)
Create an 8 second video, 16:9. Start exactly on the first image and end exactly on the second image. One continuous shot, no cuts. The camera glides forward over the misty river and the bridge towards the rising sun. The golden sunlight grows until it fills the frame, then the glow softens into sunbeams and floating golden turmeric dust inside the trading yard. The camera slows and settles on the hands lifting turmeric. Smooth, steady forward movement, photorealistic, cinematic. No text, no logos, no music, no speech.

### Clip 2 (K2 to K3)
Create an 8 second video, 16:9. Start exactly on the first image and end exactly on the second image. One continuous shot, no cuts. The camera pushes slowly forward past the hands as golden turmeric dust drifts across and fills the frame. The dust thins into fine cotton fibres floating in a beam of window light, revealing the wooden handloom. The camera settles on the weaver's hands and the red, blue and yellow striped carpet. Smooth, steady forward movement, photorealistic, cinematic. No text, no logos, no music, no speech.

### Clip 3 (K3 to K4)
Create an 8 second video, 16:9. Start exactly on the first image and end exactly on the second image. One continuous shot, no cuts. The camera glides forward over the striped carpet towards the bright window and passes through the light. Outside, it rises smoothly into the open air above green paddy fields at sunset, with the canal running straight ahead to the horizon. Smooth, steady forward movement, photorealistic, cinematic. No text, no logos, no music, no speech.

### Clip 4 (K4 to K5)
Create an 8 second video, 16:9. Start exactly on the first image and end exactly on the second image. One continuous shot, no cuts. The camera flies forward low along the canal towards the sunset. The sky darkens from orange to deep blue night, and the last glints of sun on the water turn into warm hanging light bulbs. The camera arrives in a night textile market with tall stacks of colourful fabric and settles on the two hands already joined in a firm handshake. Smooth, steady forward movement, photorealistic, cinematic. No text, no logos, no music, no speech.

### Clip 5 (K5 to K6)
Create an 8 second video, 16:9. Start exactly on the first image and end exactly on the second image. One continuous shot, no cuts. The camera moves forward past the handshake towards the glowing bulbs, which blur into soft golden points of light. Those lights float down and become small oil lamps drifting on a dark river. The camera glides over the water and settles on the wide view of the lit temple tower and the stone steps. The temple stays solid and unchanged. Smooth, steady forward movement, photorealistic, cinematic. No text, no logos, no music, no speech.

## Final video (generated 19 Dec 2026)

`clips/erode-full.mp4` (not in git): 1280x720, 24 fps, 50 s, 1200 frames, no sound. Five 10 s Gemini clips
(Gemini made 10 s although 8 s was asked), joined at K2, K3, K4 and K5, so each chapter falls every 10 s.
No hard cuts found. The visible Gemini corner star was subtracted from every frame (tint 0.298, centre 1159.5, 599.5).

## Building the website frames

The last argument says where the phone crop is centred at each picture, so the hands, loom and
temple stay in view:

`python3 -I scripts/story.py erode story/erode/clips/erode-full.mp4 story/erode/keyframes 200 0.5,0.6,0.62,0.5,0.5,0.72`
