# Gera as pedras "acrílico" do jogo (gems/acrylic-0.png … acrylic-6.png) no Blender, sem interface:
#   flatpak run org.blender.Blender -b --factory-startup --python-exit-code 1 -P blender/gems.py -- --out gems
# Opcional: --size 320 (pixels) --samples 160 --only 3 (renderiza só uma pedra)
# Mesmos formatos do jogo (SHAPES em app.js). Câmera ortográfica de cima; a pedra de raio 1
# ocupa a mesma fração da imagem que no desenho vetorial (R = 0.4 casa, imagem = 1.4 casa).
import math
import os
import sys

import bpy
import bmesh

assert bpy.app.version >= (5, 0, 0), bpy.app.version_string

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(flag, default):
    return argv[argv.index(flag) + 1] if flag in argv else default

OUT = os.path.abspath(arg("--out", "gems"))
SIZE = int(arg("--size", 320))
SAMPLES = int(arg("--samples", 160))
ONLY = arg("--only", None)
os.makedirs(OUT, exist_ok=True)


def polar(n, rad, start=-math.pi / 2, dy=0.0):
    pts = []
    for i in range(n):
        a = start + i * 2 * math.pi / n
        r = rad(i) if callable(rad) else rad
        pts.append((math.cos(a) * r, math.sin(a) * r + dy))
    return pts


# coordenadas de tela (y para baixo) → no Blender y para cima: invertido em build_gem
SHAPES = {
    "square": [(-.62, -.84), (.62, -.84), (.84, -.62), (.84, .62), (.62, .84), (-.62, .84), (-.84, .62), (-.84, -.62)],
    "hex": polar(6, 1),
    "rhombus": [(0, -1.02), (.74, 0), (0, 1.02), (-.74, 0)],
    "tri": polar(3, 1.14, -math.pi / 2, .2),
    "circle": polar(16, .93, -math.pi / 2 + math.pi / 16),
    "emerald": [(-.38, -.96), (.38, -.96), (.68, -.66), (.68, .66), (.38, .96), (-.38, .96), (-.68, .66), (-.68, -.66)],
    "star": polar(10, lambda i: .5 if i % 2 else 1.06, -math.pi / 2, .06),
}

# (formato, cor linear, transmissão, densidade da cor) — mesma ordem de GEMS em app.js
GEMS = [
    ("square",  (1.00, 0.015, 0.045), 1.0, 1.0),  # vermelho
    ("hex",     (1.00, 0.330, 0.000), 1.0, 0.7),  # laranja
    ("rhombus", (1.00, 0.760, 0.000), 1.0, 0.40), # amarelo (com brilho próprio, abaixo)
    ("tri",     (0.020, 0.800, 0.120), 1.0, 0.9), # verde
    ("circle",  (0.020, 0.300, 1.00), 1.0, 0.9),  # azul
    ("emerald", (0.700, 0.080, 1.00), 1.0, 0.8),  # roxo
    ("star",    (0.930, 0.960, 1.00), 1.0, 0.0),  # branco (cristal)
]
# leve inclinação por pedra (graus em x, y): quebra a simetria e dá reflexos mais ricos
TILT = [(9, -6), (-8, 7), (10, 5), (8, -8), (11, 7), (-9, -6), (8, 6)]


def clean():
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for x in list(coll):
            coll.remove(x)


def build_gem(shape):
    """Coroa lapidada (mesa + facetas), cinta fina e pavilhão em ponta, como uma pedra de acrílico."""
    P = [(x, -y) for x, y in SHAPES[shape]]
    n = len(P)
    cx = sum(p[0] for p in P) / n
    cy = sum(p[1] for p in P) / n
    z_top, z_gt, z_gb, z_cul = 0.40, 0.07, -0.07, -1.05
    k = 0.46 if n >= 12 else 0.56
    bm = bmesh.new()
    V = lambda x, y, z: bm.verts.new((x, y, z))
    toward = lambda x, y, f: (cx + (x - cx) * f, cy + (y - cy) * f)
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    top = [V(x, y, z_gt) for x, y in P]
    bot = [V(x, y, z_gb) for x, y in P]
    table = [V(*toward(x, y, k), z_top) for x, y in P]
    # anéis intermediários nos meios das arestas: facetas-estrela na coroa e no pavilhão
    crown_mid = [V(*toward(*mid(P[i], P[(i + 1) % n]), 0.80), 0.27) for i in range(n)]
    # no redondo (muitos lados) o pavilhão alterna profundidade, senão vira um cone liso e o centro fica chapado
    zig = (lambda i: -0.42 if i % 2 else -0.70) if n >= 12 else (lambda i: -0.55)
    pav_mid = [V(*toward(*mid(P[i], P[(i + 1) % n]), 0.50), zig(i)) for i in range(n)]
    culet = V(cx, cy, z_cul)
    bm.faces.new(table)
    for i in range(n):
        j = (i + 1) % n
        m, mj = crown_mid[i], crown_mid[j]
        bm.faces.new((table[i], table[j], m))          # estrela
        bm.faces.new((top[i], top[j], m))              # meia-lua junto à cinta
        bm.faces.new((m, top[j], table[j]))            # pipa (duas metades)
        bm.faces.new((table[j], top[j], mj))
        bm.faces.new((bot[i], bot[j], top[j], top[i])) # cinta
        q, qj = pav_mid[i], pav_mid[j]
        bm.faces.new((bot[j], bot[i], q))
        bm.faces.new((bot[j], q, qj))
        bm.faces.new((q, culet, qj))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(shape)
    bm.to_mesh(mesh)
    bm.free()
    for f in mesh.polygons:
        f.use_smooth = True
    obj = bpy.data.objects.new(shape, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.035
    bev.segments = 4
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(20)
    bev.harden_normals = True
    bev.use_clamp_overlap = True
    return obj


def acrylic(name, color, transmission, density):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["IOR"].default_value = 1.49          # acrílico (PMMA)
    bsdf.inputs["Roughness"].default_value = 0.03 if transmission >= 1 else 0.12
    if transmission < 1:  # acrílico leitoso: luz espalhada por dentro
        bsdf.inputs["Subsurface Weight"].default_value = 1.0
        bsdf.inputs["Subsurface Radius"].default_value = (0.6, 0.6, 0.7)
        bsdf.inputs["Subsurface Scale"].default_value = 0.4
    if name.endswith("-2"):  # amarelo escuro vira oliva: um pouco de brilho próprio, como acrílico fluorescente
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.55, 0.0, 1)
        bsdf.inputs["Emission Strength"].default_value = 0.16
    # cor mais densa nas partes grossas, como acrílico tingido
    vol = nt.nodes.new("ShaderNodeVolumeAbsorption")
    vol.inputs["Color"].default_value = (*color, 1)
    vol.inputs["Density"].default_value = density
    nt.links.new(vol.outputs["Volume"], nt.nodes["Material Output"].inputs["Volume"])
    return mat


def setup_scene():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 16
    sc.cycles.transmission_bounces = 16
    sc.cycles.glossy_bounces = 8
    sc.cycles.transparent_max_bounces = 16
    sc.cycles.caustics_refractive = True
    sc.cycles.caustics_reflective = True
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Punchy"

    # mundo: estúdio claro (cima mais forte), é o que a pedra refrata e reflete
    world = bpy.data.worlds.new("Studio")
    sc.world = world
    nt = world.node_tree
    bg = nt.nodes["Background"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.5
    ramp.color_ramp.elements[0].color = (0.12, 0.12, 0.14, 1)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.35, 0.35, 0.38, 1)
    map_ = nt.nodes.new("ShaderNodeMapRange")
    map_.inputs["From Min"].default_value = -1
    map_.inputs["From Max"].default_value = 1
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])  # no mundo, Generated = direção do raio
    nt.links.new(sep.outputs["Z"], map_.inputs["Value"])
    nt.links.new(map_.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.0

    # luz principal em cima/esquerda da tela (como no jogo) + anel de faixas de luz de estúdio:
    # cada faceta reflete/refrata uma faixa diferente, o que dá o brilho de pedra lapidada
    def area(name, loc, power, sx, sy=None, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = power
        ld.color = color
        if sy is None:
            ld.size = sx
        else:
            ld.shape = "RECTANGLE"
            ld.size, ld.size_y = sx, sy
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        sc.collection.objects.link(ob)
        d = -ob.location.normalized()
        ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        return ob
    area("Key", (-3.0, 3.5, 6.0), 700, 2.5)
    for i in range(8):
        a = math.radians(i * 45 + 22.5)
        el = math.radians(28 if i % 2 else 52)
        r = 5.0
        loc = (math.cos(a) * math.cos(el) * r, math.sin(a) * math.cos(el) * r, math.sin(el) * r)
        # mais forte no lado de cima/esquerda da tela
        power = 260 if math.cos(a - math.radians(130)) > 0 else 110
        area(f"Strip{i}", loc, power, 2.6, 0.35)
    area("Under", (0.0, 0.0, -4.0), 260, 5.0)

    # sem chão: a sombra é desenhada pelo jogo. A luz de baixo atravessa o acrílico e faz a cor "acender".
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.type = "ORTHO"
    cam_d.ortho_scale = 3.5
    cam = bpy.data.objects.new("Cam", cam_d)
    cam.location = (0, 0, 10)
    sc.collection.objects.link(cam)
    sc.camera = cam


def main():
    clean()
    setup_scene()
    for i, (shape, color, transmission, density) in enumerate(GEMS):
        if ONLY is not None and str(i) != ONLY:
            continue
        obj = build_gem(shape)
        obj.rotation_euler = (math.radians(TILT[i][0]), math.radians(TILT[i][1]), 0)
        obj.data.materials.append(acrylic(f"acrylic-{i}", color, transmission, density))
        bpy.context.scene.render.filepath = os.path.join(OUT, f"acrylic-{i}.png")
        bpy.ops.render.render(write_still=True)
        print("[gems] ok", shape, bpy.context.scene.render.filepath)
        bpy.data.objects.remove(obj)


if __name__ == "__main__":  # jelly.py importa este arquivo para reaproveitar formatos e luz
    main()
