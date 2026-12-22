# 三星堆浮雕冰箱贴底模

`create_relief_fridge_magnet.py` 是一个 Blender 4.2+ 建模脚本。运行后会在本目录生成：

- `sanxingdui_relief_magnet.blend`：可编辑工程文件。
- `sanxingdui_relief_magnet.glb`：网页 3D 预览模型。

在 PowerShell 中运行：

```powershell
blender --background --python .\create_relief_fridge_magnet.py
```

工程按米保存、以毫米显示。主体尺寸约为 68 × 76 mm，底座厚 5 mm。打开 Blend 后，在 Outliner 中可以分别展开 `00 底模`、`10 可替换主体`、`20 可替换纹样`、`30 可选配件` 和 `90 背面结构`。隐藏或替换集合中的对象即可组合不同版本。

这是用于交互原型的概念模型。文物造型、浮雕高度、最小线宽、磁铁结构和材料颜色应根据实际制造工艺及实体打样调整；网页预览不能代替工艺确认。
