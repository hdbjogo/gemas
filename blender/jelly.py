# Gera as pedras de gelatina (gems/jelly-0.png … jelly-6.png): mesmos formatos e cores das de acrílico,
# mas com cantos arredondados, topo estufado como bala de goma, material translúcido e bolhinhas de ar.
#   flatpak run org.blender.Blender -b --factory-startup --python-exit-code 1 -P $PWD/blender/jelly.py -- --out $PWD/gems
# Opcional: --size 256 --samples 256 --only 3
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import bmesh  # noqa: E402
import gems  # noqa: E402  (formatos, cores, cena e luz de estúdio)

OUT, ONLY = gems.OUT, gems.ONLY

# cores um pouco mais claras e "doces" que as do acrílico; (cor linear, densidade da cor)
JELLY = [
    ((1.00, 0.020, 0.060), 2.6),   # vermelho (morango)
    ((1.00, 0.280, 0.000), 2.0),   # laranja
    ((1.00, 0.780, 0.000), 0.9),   # amarelo (limão, com brilho próprio)
    ((0.030, 0.800, 0.100), 2.4),  # verde
    ((0.020, 0.250, 1.000), 2.4),  # azul
    ((0.600, 0.050, 1.000), 2.4),  # roxo (uva)
    ((0.950, 0.960, 1.000), 0.0),  # branco (leitoso, abaixo)
]
TILT = [(6, -4), (-5, 5), (6, 4), (5, -5), (6, 4), (-5, -4), (5, 4)]


def rounded_outline(P, r, seg=7):
    """Arredonda cada canto do contorno com uma curva (fica 'fofinho' sem perder o formato)."""
    out = []
    n = len(P)
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        la = math.dist(a, b)
        lc = math.dist(c, b)
        d = min(r, 0.45 * la, 0.45 * lc)
        p1 = (b[0] + (a[0] - b[0]) / la * d, b[1] + (a[1] - b[1]) / la * d)
        p2 = (b[0] + (c[0] - b[0]) / lc * d, b[1] + (c[1] - b[1]) / lc * d)
        for k in range(seg + 1):
            t = k / seg
            out.append(((1 - t) ** 2 * p1[0] + 2 * (1 - t) * t * b[0] + t * t * p2[0],
                        (1 - t) ** 2 * p1[1] + 2 * (1 - t) * t * b[1] + t * t * p2[1]))
    return out


# perfil de travesseiro: (fração do contorno, altura). Topo bem estufado, fundo mais achatado.
TOP = [(0.99, 0.11), (0.965, 0.20), (0.925, 0.28), (0.87, 0.34), (0.79, 0.39), (0.68, 0.43),
       (0.54, 0.46), (0.38, 0.48), (0.20, 0.49)]
BOTTOM = [(0.99, -0.09), (0.955, -0.16), (0.90, -0.21), (0.80, -0.25), (0.62, -0.27), (0.35, -0.28)]


def build_jelly(shape):
    P = [(x * 1.03, -y * 1.03) for x, y in gems.SHAPES[shape]]
    O = rounded_outline(P, 0.30)
    m = len(O)
    cx = sum(p[0] for p in P) / len(P)
    cy = sum(p[1] for p in P) / len(P)
    bm = bmesh.new()

    def ring(f, z):
        return [bm.verts.new((cx + (x - cx) * f, cy + (y - cy) * f, z)) for x, y in O]

    def bridge(r1, r2):
        for i in range(m):
            j = (i + 1) % m
            bm.faces.new((r1[i], r1[j], r2[j], r2[i]))

    equator = ring(1.0, 0.0)
    prev = equator
    for f, z in TOP:
        cur = ring(f, z)
        bridge(prev, cur)
        prev = cur
    top_c = bm.verts.new((cx, cy, 0.495))
    for i in range(m):
        bm.faces.new((prev[i], prev[(i + 1) % m], top_c))
    prev = equator
    for f, z in BOTTOM:
        cur = ring(f, z)
        bridge(prev, cur)
        prev = cur
    bot_c = bm.verts.new((cx, cy, -0.282))
    for i in range(m):
        bm.faces.new((prev[i], prev[(i + 1) % m], bot_c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(shape)
    bm.to_mesh(mesh)
    bm.free()
    for f in mesh.polygons:
        f.use_smooth = True
    obj = bpy.data.objects.new(shape, mesh)
    bpy.context.scene.collection.objects.link(obj)
    sub = obj.modifiers.new("Smooth", "SUBSURF")
    sub.levels = sub.render_levels = 2
    return obj, (cx, cy)


def jelly_material(name, color, density, milky):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1.35            # gelatina
    bsdf.inputs["Roughness"].default_value = 0.10
    bsdf.inputs["Coat Weight"].default_value = 0.7     # superfície molhada e brilhante
    bsdf.inputs["Coat Roughness"].default_value = 0.03
    if name.endswith("-2") or milky:  # amarelo e branco escuros ficam sem graça: um pouco de brilho próprio
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.6, 0.0, 1) if not milky else (1, 1, 1, 1)
        bsdf.inputs["Emission Strength"].default_value = 0.24 if not milky else 0.38
    out = nt.nodes["Material Output"]
    add = nt.nodes.new("ShaderNodeAddShader")
    absorb = nt.nodes.new("ShaderNodeVolumeAbsorption")
    absorb.inputs["Color"].default_value = (*color, 1)
    absorb.inputs["Density"].default_value = density
    scatter = nt.nodes.new("ShaderNodeVolumeScatter")   # leve turvo: a luz "acende" a gelatina por dentro
    tint = tuple(0.55 + 0.45 * c for c in color)
    scatter.inputs["Color"].default_value = (*tint, 1)
    scatter.inputs["Density"].default_value = 4.0 if milky else 0.45
    scatter.inputs["Anisotropy"].default_value = 0.35
    nt.links.new(absorb.outputs["Volume"], add.inputs[0])
    nt.links.new(scatter.outputs["Volume"], add.inputs[1])
    nt.links.new(add.outputs["Shader"], out.inputs["Volume"])
    return mat


def bubble_material():
    mat = bpy.data.materials.new("bolha")
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1 / 1.35        # ar dentro da gelatina
    bsdf.inputs["Roughness"].default_value = 0.0
    return mat


def add_bubbles(parent, center, seed, mat):
    rng = random.Random(seed)
    for k in range(rng.randint(2, 3)):
        bm = bmesh.new()
        rad = rng.uniform(0.045, 0.085)
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=rad)
        mesh = bpy.data.meshes.new(f"bolha{k}")
        bm.to_mesh(mesh)
        bm.free()
        for f in mesh.polygons:
            f.use_smooth = True
        mesh.materials.append(mat)
        ob = bpy.data.objects.new(f"bolha{k}", mesh)
        a = rng.uniform(0, 2 * math.pi)
        d = rng.uniform(0.1, 0.42)
        ob.location = (center[0] + math.cos(a) * d, center[1] + math.sin(a) * d, rng.uniform(-0.08, 0.22))
        ob.parent = parent
        bpy.context.scene.collection.objects.link(ob)


def main():
    gems.clean()
    gems.setup_scene()
    sc = bpy.context.scene
    sc.cycles.volume_bounces = 4
    # softbox grande em cima/esquerda: o reflexo molhado típico de bala de goma
    ld = bpy.data.lights.new("Soft", "AREA")
    ld.energy, ld.size = 900, 3.2
    soft = bpy.data.objects.new("Soft", ld)
    soft.location = (-2.6, 3.0, 5.0)
    soft.rotation_euler = (-soft.location).normalized().to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(soft)
    # a luz de baixo atravessaria a gelatina reta e lavaria a cor: aqui ela fica fraca
    bpy.data.objects["Under"].data.energy = 90
    for i, (shape, *_rest) in enumerate(gems.GEMS):
        if ONLY is not None and str(i) != ONLY:
            continue
        color, density = JELLY[i]
        obj, center = build_jelly(shape)
        obj.rotation_euler = (math.radians(TILT[i][0]), math.radians(TILT[i][1]), 0)
        obj.data.materials.append(jelly_material(f"jelly-{i}", color, density, milky=(i == 6)))
        sc.render.filepath = os.path.join(OUT, f"jelly-{i}.png")
        bpy.ops.render.render(write_still=True)
        print("[jelly] ok", shape, sc.render.filepath)
        for ob in list(sc.objects):
            if ob.type == "MESH":
                bpy.data.objects.remove(ob)


main()
