"""生成 Android 壳启动图标（mipmap 各密度）与网页 favicon。
用纯 PIL 画一个像素风图标：深绿底 + 暖木框 + 金色稻穗/小茅屋意象，避免依赖外部素材。
运行：python scripts/make_icons.py
输出：
  android/app/src/main/res/mipmap-*/ic_launcher.png
  farm-game-v2/public/icon-192.png（同时用于 PWA / APK 兜底下载页）
"""
from PIL import Image, ImageDraw
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # farm-game-v2
REPO = os.path.dirname(ROOT)
ANDROID_RES = os.path.join(REPO, 'android', 'app', 'src', 'main', 'res')


def draw_icon(size=192):
    # 先在 48x48 逻辑像素上画（每格 = size/48），保证像素硬边
    n = 48
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # 圆角底：深绿
    d.rounded_rectangle([0, 0, n - 1, n - 1], radius=9, fill=(33, 60, 51, 255))
    # 天空渐变条带（几档绿）
    d.rectangle([4, 4, n - 5, 18], fill=(47, 80, 66, 255))
    d.rectangle([4, 18, n - 5, 26], fill=(63, 107, 74, 255))

    # 远山
    d.polygon([(4, 26), (16, 16), (26, 26)], fill=(46, 84, 62, 255))
    d.polygon([(20, 26), (34, 14), (44, 26)], fill=(52, 94, 68, 255))

    # 土地
    d.rectangle([4, 26, n - 5, n - 5], fill=(94, 148, 64, 255))
    d.rectangle([4, 26, n - 5, 29], fill=(134, 188, 94, 255))
    # 田垄
    for y in range(32, 43, 4):
        d.rectangle([7, y, n - 8, y + 1], fill=(63, 107, 46, 255))

    # 茅屋：墙 + 屋顶 + 门
    d.rectangle([14, 21, 33, 34], fill=(242, 224, 190, 255))
    d.rectangle([14, 21, 33, 23], fill=(192, 138, 82, 255))
    d.polygon([(11, 22), (23, 11), (36, 22)], fill=(192, 138, 82, 255))
    d.polygon([(13, 21), (23, 13), (34, 21)], fill=(217, 169, 106, 255))
    d.rectangle([21, 26, 26, 34], fill=(138, 90, 50, 255))
    d.rectangle([16, 26, 19, 29], fill=(255, 229, 138, 255))  # 窗
    # 红灯笼
    d.rectangle([12, 22, 13, 25], fill=(201, 79, 58, 255))
    d.rectangle([34, 22, 35, 25], fill=(201, 79, 58, 255))

    # 稻穗：前景几株金穗
    for x in (9, 38, 40):
        d.rectangle([x, 30, x + 1, 40], fill=(63, 107, 46, 255))
    for (x, y) in ((8, 28), (10, 29), (12, 28), (37, 29), (39, 28), (41, 29)):
        d.rectangle([x, y, x + 1, y + 2], fill=(245, 197, 66, 255))
    d.rectangle([9, 29, 10, 31], fill=(255, 229, 138, 255))
    d.rectangle([38, 29, 39, 31], fill=(255, 229, 138, 255))

    # 外框暖木
    d.rounded_rectangle([0, 0, n - 1, n - 1], radius=9, outline=(138, 90, 50, 255), width=2)
    return im.resize((size, size), Image.NEAREST)


DENSITIES = {
    'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192,
}

def main():
    for name, px in DENSITIES.items():
        d = os.path.join(ANDROID_RES, 'mipmap-' + name)
        os.makedirs(d, exist_ok=True)
        draw_icon(px).save(os.path.join(d, 'ic_launcher.png'))
        print('icon', name, px)
    pub = os.path.join(ROOT, 'public', 'icon-192.png')
    draw_icon(192).save(pub)
    print('web icon', pub)

if __name__ == '__main__':
    main()
