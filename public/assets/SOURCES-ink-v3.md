# Ink v3 — локальные источники

Все модели и PBR-карты в этом списке — Poly Haven, CC0:
https://polyhaven.com/license

| Локальный файл | Источник | Использование |
| --- | --- | --- |
| `models/WoodenTable_01_1k.gltf` + BIN + textures | https://polyhaven.com/a/WoodenTable_01 | Основной рабочий стол, заменяет процедурную столешницу и тумбы |
| `models/WoodenChair_01_1k.gltf` + BIN + textures | https://polyhaven.com/a/WoodenChair_01 | Основной стул и повёрнутый гостевой стул у окна |
| `models/drawer_cabinet_1k.gltf` + BIN + textures | https://polyhaven.com/a/drawer_cabinet | Комод справа от стола |
| `pbr/wooden_planks_*_1k.jpg` | https://polyhaven.com/a/wooden_planks | Пол: фотографические diffuse, OpenGL normal, roughness |

Заготовки предоставлены локально в `/tmp/atelier-ink-v3-assets`; перед копированием проверены фактические размеры BIN по GLTF и читаемость всех JPG. Модели сохранены без переработки исходных файлов, размещены и масштабированы в `src/room.js`. Материалы glTF сохраняют diffuse/normal/metallic-roughness. Для пола используются три отдельные карты; diffuse — sRGB, normal и roughness — линейные данные. WoodFloor064 не использован.

В рантайме все ассеты загружаются с origin проекта, внешних CDN/API нет.

Персонаж C.C., документы, монитор и этюды остаются существующими локальными извлечениями утверждённого арта; CC0-лицензия Poly Haven к ним не относится. Изображения чужих сайтов в сцену не переносились. Старые curtsy/morph-файлы сохранены, новая точка входа их не загружает.
