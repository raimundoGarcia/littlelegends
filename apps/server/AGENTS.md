# Guía para el servidor

Estas reglas se aplican al trabajo dentro de `apps/server`. Amplíalas cuando se acuerden nuevas decisiones de arquitectura o de diseño del juego.

## Arquitectura

- Mantén las dependencias dirigidas hacia dentro: presentación e infraestructura pueden depender de aplicación y dominio; el dominio no depende de ninguna otra capa.
- **Dominio (`src/domain`)**: contiene el estado, conceptos y reglas que determinan el resultado del juego. Aquí pertenecen las reglas de combate (iniciativa, turnos, puntos de acción, casteos y efectos), las capacidades de clases y enemigos, y las reglas que definen mapas válidos.
- **Aplicación (`src/application`)**: coordina casos de uso, como crear una partida, ejecutar una acción, avanzar un turno o solicitar la generación de un mapa. No dupliques aquí reglas del dominio.
- **Puertos (`src/application/ports`)**: define las dependencias externas que necesitan los casos de uso, como repositorios o fuentes de aleatoriedad.
- **Infraestructura (`src/infrastructure`)**: implementa adaptadores concretos, como persistencia y acceso a servicios externos.
- **Presentación (`src/presentation`)**: traduce protocolos y solicitudes (HTTP/WebSocket) a casos de uso y serializa sus respuestas. No decide reglas del juego.

## Reglas de diseño

- Mantén el dominio independiente de Node.js, HTTP/WebSocket, bases de datos, reloj del sistema y detalles de interfaz.
- Modela conceptos de juego y sus invariantes con tipos y funciones explícitos; evita jerarquías rígidas de clases cuando datos y capacidades expresen mejor las diferencias.
- La aplicación decide cuándo se ejecuta una operación; el dominio decide si es válida y cuál es su resultado.
- La generación de mapas puede usar reglas o servicios del dominio, pero su invocación se coordina desde aplicación. Pasa la semilla o la fuente aleatoria como dependencia explícita; no uses aleatoriedad global implícita dentro del dominio.
- No inventes mecánicas que todavía no se hayan acordado. Si una regla está abierta, pide definición antes de implementarla y refleja la decisión en pruebas.
- Prioriza pruebas unitarias deterministas para reglas del dominio y pruebas de casos de uso para la coordinación entre dominio y puertos.

## Sistemas de juego

- Iniciativa, turnos y progreso/interrupción de casteos son reglas del dominio, no lógica de rutas HTTP ni de persistencia.
- Mantén diferenciadas las definiciones de contenido (por ejemplo, catálogo de clases o enemigos) del estado de una unidad concreta en una partida.
- Implementa los sistemas de forma incremental: empieza por un flujo pequeño y coherente y amplíalo cuando sus reglas estén definidas.

## Fuente de verdad de las mecánicas

- Consulta [`docs/gameplay/initiative-and-casting.md`](./docs/gameplay/initiative-and-casting.md) para las reglas acordadas de iniciativa y casteo, incluidos los aspectos que todavía no están implementados.
- Mantén esa especificación, el código del dominio y sus pruebas alineados cuando se acuerde o cambie una regla.
- No inventes mecánicas pendientes. Si una regla no está definida en la especificación, pide que se concrete antes de implementarla.
