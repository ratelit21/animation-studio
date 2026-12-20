# Окно регистрации: рабочее окружение

Это отдельная локальная ветка **studio/director-cut**. История предыдущей версии сохранена. Команды не публикуют сайт, не меняют GitHub и не покупают ассеты.

## Что здесь является оригиналом

- Исходные модули Blender: `studio/director/{architecture,city,furniture,props}.py`, материалы и рисунки в `studio/director/assets/`. Авторская раскадровка CUT 07 лежит на столе; это не рисунок C.C. Рисунок пользователя остаётся в `public/assets/manga-office/academy-original.png`.
- `.project/REQUIREMENTS.md` содержит оригинальные требования. Последняя проверенная стадия и следующая задача: `.project/HANDOFF.md`; вопросы приёмки: `.project/QUALITY_GATES.md`. Узнать, какая версия действительно готова, нужно по свежему отчёту и фактическому просмотру.
- Принятый мастер третьей визуальной итерации: `.project/build/director-master.blend`, SHA-256 `561b17664b6cce2d43eef7ae6b75949892224cc05c86b4ad3aedd17eff727a1f`. Его четыре проверенных PNG — `.project/evidence/g2/*-r3.png`. Пересобранный .blend не считается автоматически принятым, даже если его исходники выглядят похожими.
- В мастер входят два CC0-ассета Poly Haven. Их подлинные исходные glTF-модели с зависимостями лежат в `.project/candidates/stationery_supplies/` и `.project/candidates/binder_notebook/`. Не удаляйте их при переносе локальной рабочей копии. Кураторские оригиналы концепции находятся в `.project/concepts/`, не в runtime GLB. Источники и оговорки о правах: `.project/ASSETS.md`.

## Воспроизвести авторский рендер

Для проверки готового сайта Blender не нужен. Для переавторинга использовался Blender 4.5 Cycles в фоновом режиме. Перед существенными изменениями сохраните копию исходного .blend. Перейдите в корень рабочей копии, положите путь к бинарнику Blender в BLENDER. Одна команда собирает сцену и пишет четыре PNG; существующий авторский master будет заменён результатом этой команды:

```sh
"$BLENDER" --background --factory-startup --python-exit-code 1 \
  --python studio/director/assemble.py -- --draft --size 1280 --samples 20 --suffix=-candidate
```

Сначала независимо сравните кадры с концепцией B. Лишь после принятия используйте хэш именно проверенного мастер-файла:

```sh
MASTER=.project/build/director-master.blend
SHA=$(shasum -a 256 "$MASTER" | cut -d' ' -f1)
"$BLENDER" --background --factory-startup --threads 4 --python-exit-code 1 \
  --python studio/director/export_director.py -- --master "$MASTER" \
  --plan .project/evidence/export-fixture/registration-plan.json \
  --output .project/build/fresh-web-export --approved-master-sha256 "$SHA" --samples 48
"$BLENDER" --background "$MASTER" --python-exit-code 1 \
  --python studio/director/capture_world.py -- --out .project/build/fresh-probe \
  --accepted-sha256 "$SHA" --samples 24
```

Каталоги вывода обязаны быть новыми: эти команды не затирают принятую поставку. В экспорт передаются сами сетки, авторская PBR-развёртка UV0, отдельные линейные HDR lightmaps на UV1 и реальные интерактивные узлы. `rig.json` и полный HDR-зонд содержат освещение и камеры той же физической студии. Сохраните их рядом с подготовленными GLB и атласами перед запуском зрительной проверки. Никаких запечённых фотографий комнаты вместо декорации.

## Сверка браузера и Blender

Зависимости и команды Vite описаны в корневом package.json. Если зависимости ещё не установлены и установка разрешена, выполните `npm ci`. Из корня: `npm run dev -- --port 4185 --strictPort`. Сервер по конфигурации слушает только `127.0.0.1`. При занятом порте не останавливайте чужой сервер.

Независимый просмотрщик без интерфейса школы: `studio/director/parity.html`; тестовый драйвер `.project/evidence/g3-tooling/run-real.cjs`. Событие загрузки GLB само по себе не доказывает качества: сравните четыре одноимённых кадра с мастер-рендерами, а интерактивность оценивайте отдельно на корневой странице. Контактные тени, спокойное стекло и графика дисплея важнее совпадения единственного среднего числа. Перенос в другую систему хрупок, если потеряны локальные исходники и файлы лицензий; не заменяйте ими другие ассеты молча.
