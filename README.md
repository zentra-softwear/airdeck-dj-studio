# AirDeck Studio — DJ por Gestos, Samples Reales y Mic-to-Instrument

Estudio web interactivo de producción musical y DJ controlado por cámara y gestos manuales, construido sobre **bibliotecas de sonidos muestreados reales** (sin osciladores ni bips sintéticos aleatorios).

## Características principales

- **Biblioteca de sonidos 100% reales (`smplr`)**:
  - **5 Kits de Batería Hardware reales**: Roland `TR-808`, LinnDrum `LM-2`, `Roland CR-8000`, `MFB-512` y `Casio RZ-1`.
  - **20 Instrumentos Melódicos Muestreados Reales**: Steinway Grand Piano (`SplendidGrandPiano`), Wurlitzer EP-200, Yamaha CP-80, Rhodes Electric Piano, Guitarra Nylon, Guitarra Eléctrica Clean, Violín, Ensamble de Cuerdas, Bajo Finger, Slap Bass, Saxofón Tenor, Trompeta, Flauta, Vibráfono, Marimba, Kalimba, Steel Drums y más (`MusyngKite` SoundFonts).
  - **Custom Sampler**: Arrastra y suelta tus propios `.wav`, `.mp3` u `.ogg`, o graba sonidos reales directamente desde tu micrófono en 8 pads independientes.
- **Control por Cámara y Gestos (`@mediapipe/tasks-vision`)**:
  - **Swipe Izquierda / Derecha** (palma abierta con desplazamiento horizontal) para deslizar entre los 4 decks del estudio.
  - **Air-Drumming y Pinch Hit**: Mueve tus manos sobre la cuadrícula 4×2 y haz *pinch* (pulgar + índice) o baja la mano con impulso para disparar beats reales con sensibilidad de velocidad.
  - **DJ Filter & FX en el aire**: En el Deck de Mixer, mueve tu mano en el aire para barrer el filtro DJ (Low-Pass / High-Pass) y abrir Reverb/Delay sincronizado al BPM.
- **4 Interfaces Deslizables (Swipeable Decks)**:
  1. **01 Beat Deck**: Selector de kits reales, 8 Air-Pads, secuenciador de 16 pasos, grooves precargados y grabación `OVERDUB` en vivo.
  2. **02 DJ Mixer & FX**: Superficie XY de filtro/delay/reverb, mezclador de stems (Drums, Melodía, Sampler, Master) y grabadora de sesión maestra en **WAV 16-bit**.
  3. **03 Mic → Instrumento**: Graba una melodía tarareada/silbada (algoritmo de pitch **YIN** + cuantizador de escala musical + Piano Roll interactivo) y adáptala al instante a cualquier instrumento real, o graba un ritmo/beatbox para mapearlo automáticamente a Kick/Snare/Hi-Hat en tu batería real.
  4. **04 Biblioteca & Sampler**: Explorador de instrumentos reales con teclado de audición de 2 octavas y 8 pads personalizados.

## Instalación y ejecución local

```bash
npm install
npm run dev
```

Abre la URL local (`http://localhost:5173`) en Chrome, Edge o Safari para usar cámara y micrófono en tiempo real.

## Controles de teclado (alternativos a cámara)

- `Espacio`: Play / Stop del secuenciador
- `A S D F G H J K`: Disparar los 8 pads de batería
- `R`: Activar / desactivar grabación Overdub en vivo
- `←` / `→`: Swipe entre los 4 decks

## Tests y build

```bash
npm test
npm run build
```
