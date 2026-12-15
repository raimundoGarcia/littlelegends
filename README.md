# Little Legends

Monorepo inicial para un juego con Godot 4+ y un servidor Node.js/TypeScript.

## Estructura

- `apps/godot`: cliente y proyecto del motor Godot.
- `apps/server`: servidor organizado en capas de Clean Architecture.

## Servidor

Desde `apps/server`, ejecuta `npm install` y luego:

- `npm run dev`: inicia el servidor en modo desarrollo.
- `npm run build`: compila TypeScript en `dist/`.
- `npm start`: inicia la compilación en `dist/`.
- `npm run typecheck`: valida los tipos sin generar archivos.
- `npm test`: ejecuta las pruebas del servidor.

El servidor usa HTTP integrado de Node.js y expone `GET /health`. La persistencia todavía no está implementada ni ligada a un motor de base de datos. Las dependencias apuntan hacia dentro: presentación/adaptadores pueden depender de aplicación y dominio, no al revés.

## Juego

Abre `apps/godot/project.godot` con Godot 4 o superior. La escena principal está en `apps/godot/scenes/main.tscn`.

