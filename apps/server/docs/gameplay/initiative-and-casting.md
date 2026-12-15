# Iniciativa y casteo

Este documento es la referencia de diseño para las reglas de iniciativa y casteo del servidor. Las reglas acordadas aquí incluyen tanto el comportamiento implementado como las reglas que aún deberá cubrir el dominio.

## Iniciativa y cola de turnos

- Cada personaje o enemigo tiene un valor de iniciativa y una barra que empieza en `0` y tiene un umbral de `100`.
- En cada tick lógico, las unidades que aún no estén listas avanzan su barra según su valor de iniciativa. La barra no supera `100`.
- Al alcanzar `100`, la unidad entra en la cola de activaciones. Su barra permanece llena mientras espera y se reinicia a `0` después de completar su turno.
- La cola es FIFO: se conserva el orden en que los eventos quedan listos.
- Si varias unidades alcanzan `100` en el mismo tick, se ordenan como un grupo empatado. La prioridad inicial entre bandos rota en cada empate; dentro de cada bando también rota qué unidad va primero. Después de ordenar el grupo, sus eventos conservan ese orden en la cola.
- Los ticks son tiempo lógico del combate, no segundos ni milisegundos de reloj real. El planificador puede saltar directamente al tick del siguiente evento en vez de simular cada tick o fotograma.
- Los valores de iniciativa pueden cambiar durante el combate. Los cambios afectan el progreso futuro; una barra que ya llegó a `100` permanece lista.

## Casteos

- Un casteo no instantáneo tiene un progreso propio y un umbral de progreso requerido. El progreso aumenta en la línea temporal compartida a la iniciativa actual del lanzador, incluso entre sus activaciones.
- Los casteos de duración superior a `100` pueden seguir activos cuando vuelve a llegar el turno del lanzador.
- Si el lanzador recibe su turno mientras el casteo sigue pendiente, puede continuar cargándolo o cancelarlo. Continuar no cuesta PA de mantenimiento; puede realizar otras acciones, pero no iniciar otro hechizo o habilidad con casteo mientras mantenga uno pendiente.
- Los PA se reponen al comenzar cada turno. Cancelar voluntariamente o interrumpir un casteo no consume PA ni limita las acciones del turno actual.
- Los recursos del hechizo se consumen al iniciar el casteo y no se reembolsan al cancelarlo o interrumpirlo.
- El daño normal y el desplazamiento no interrumpen por sí solos. La muerte, el silencio o una habilidad/efecto que indique explícitamente que interrumpe la concentración sí cancelan el casteo.
- Un casteo instantáneo tiene duración `0` y se resuelve inmediatamente.

## Empates entre eventos

- Si una resolución de casteo y una activación alcanzan su umbral en el mismo tick, la resolución del casteo se procesa primero.
- Si alcanzan el umbral en ticks distintos, se respeta el orden FIFO de llegada a la cola.
- Los eventos de casteo que alcanzan su umbral en el mismo tick se ordenan por el orden en que se iniciaron.

## Alcance actual del planificador

`InitiativeScheduler` implementa el avance lógico, las barras de iniciativa, el orden de activaciones, la progresión y cancelación/interrupción de casteos y la precedencia de casteos en empates exactos. El consumo de PA y recursos, su reposición al inicio del turno y la aplicación de los efectos del juego pertenecen a los componentes de dominio que coordinen las acciones; el planificador no los modifica.
