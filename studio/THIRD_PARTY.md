# Work by others in the studio

Npm packages carry their own licences in `node_modules`. The parts below were adapted by hand.

| Project | Licence | What the studio took |
|---|---|---|
| [FableCut](https://github.com/ronak-create/FableCut), Copyright (c) 2026 ronak-create | MIT | Finding the beat in music (`src/lib/sound.ts`) |
| [wind-comic](https://github.com/ChrisChen667788/wind-comic), Copyright (c) 2026 ChrisChen667788 | MIT | Values for lowering music under speech (`src/lib/finish.ts`), the idea of exporting the edit to other programs |
| [drama-skills](https://github.com/zenstory-ai/drama-skills), Copyright (c) 2026 drama-skills contributors | MIT | Editing rules: how tightly to cut around speech, colour matching, subtitle position, checks on the finished file (`src/lib/cut.ts`, `src/lib/finish.ts`) |
| [screenplay-skills](https://github.com/PlotPartyAI/screenplay-skills), Copyright (c) 2026 Third Space AI Inc. (Plot Party) | MIT | Limits for vertical drama scripts (`src/lib/script-check.ts`, `src/lib/assistant.ts`) |
| [ViMax](https://github.com/HKUDS/ViMax), Copyright (c) 2025 | MIT | Which earlier shots a new shot should match (`src/lib/prompt.ts`) |
| [Geist](https://github.com/vercel/geist-font), Copyright (c) 2023 Vercel, in collaboration with basement.studio | SIL OFL 1.1, in `assets/Geist-LICENSE.txt` | Subtitle font |

Used at run time, not copied into the code: [Blender](https://www.blender.org) (GPL, started as a separate program; what it renders is yours), surfaces from [Poly Haven](https://polyhaven.com) (CC0), [Whisper](https://github.com/openai/whisper) base (MIT) through [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0).

Before adding anything: check that the licence allows commercial use, keep the notice here, and leave out projects that are AGPL, GPL, non-commercial or without a licence.

## MIT licence (applies to the MIT projects above, each with its own copyright line)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
