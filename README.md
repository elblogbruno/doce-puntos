# Doce Puntos

Fútbol 5 y fútbol 11 en 3D en el escenario de un festival de la canción. Pasa, chuta y dale efecto al balón en el aire. Elige un truco antes de cada partido e intenta ganar a ocho países seguidos.

**Jugar: https://doce-puntos.pages.dev**

[![Ver el vídeo](media/doce-puntos.webp)](media/doce-puntos.mp4)

Dos modos, cada uno con su festival y su récord: **Fútbol 5**, con vallas en las bandas, y **Fútbol 11**, en un campo de 100 x 64 con dos partes y saques de banda. En los dos puedes hacer salir a tu portero manteniendo I (o el botón Portero) y llevarlo tú cuando tiene el balón.

En español, con teclado o pantalla táctil. Se puede jugar entero sin sonido.

## Desarrollo

No hay nada que instalar ni compilar: sirve la carpeta `public/`.

- `public/index.html`: interfaz, dibujo (Three.js) y mandos
- `public/sim.js`: reglas y simulación
- `node test.js`: comprueba las reglas y simula partidos y festivales completos para medir la dificultad (tarda unos minutos; `node test.js once` ejecuta solo lo que contiene «once»)

Juego hecho por fans, sin relación con Eurovisión ni con los artistas. Los jugadores de años futuros son inventados.

Hecho por [elblogbruno](https://brunomoya.com). Más juegos en la [sala de juegos](https://brunomoya.com/juegos/).
