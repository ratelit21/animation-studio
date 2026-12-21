# G6 R2 · две жилые средние секции
Для воспроизведения рабочего пакета используйте приложенный `mid-right-R2-artwork.glb`; редактируемый упакованный Blender-исходник рядом. Разработанный свет вычислялся отдельно для каждой из двух жилых секций в Cycles. Ближний новый фасад G6 и дальняя CC0-фотография при этой операции неизменны. Источник материала — оригинальные [Poly Haven Plastered Wall 02](https://polyhaven.com/a/plastered_wall_02) и [Concrete Tile Facade](https://polyhaven.com/a/concrete_tile_facade), CC0; изображения и контрольные отпечатки рядом/в родительской папке `PROVENANCE.md`. Коммерческие работы использовались как референсы, их код и ассеты не входят в пакет.

Для повторного физического запекания из корня проекта, при установленном Blender 4.5 и наличии упакованного мастера G6 R1:
```sh
out="$PWD/.project/build/city-r2-fresh"
city="$PWD/studio/director/assets/city/g6-mid-right-r2"
blender -b .project/build/g6-native-r1/director-master-g6.blend -t 7 --python "$city/city_r2.py" -- "$out"
python3 "$city/refine_right.py" "$out" # NumPy, Pillow
blender -b "$out/mid-right-R2-baked.blend" -t 4 --python "$city/refine_export.py" -- "$out"
```
Запекание заново может давать численные отличия; для точной поставки используйте файлы из `SHA256SUMS`. Сборка не имитирует физически точные отражения в стекле на всех ракурсах: есть локальные запечённые отражения. `merge.py MODULE INPUT OUTPUT` меняет активные корни только двух указанных групп; текущую работающую сборку напрямую не заменять.
