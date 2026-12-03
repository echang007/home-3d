# VERSION 2: builds the kitchen + dining furniture for home-3d V2 and exports GLBs to v2/models.
# Run inside Blender:  exec(open(r"<repo>/blender/build_furniture.py").read())
# House coordinates are millimetres from the floor plan: x = east, y = south, z = up.
# Blender:  X = x/1000, Y = -y/1000, Z = z/1000   ->  glTF/three: (x, z, y) in metres.
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector

REPO = r"C:/Users/thiph/Documents/GitHub/home-3d/v2"
TEX = REPO + "/textures"
MODELS = REPO + "/models"
os.makedirs(TEX, exist_ok=True)
os.makedirs(MODELS, exist_ok=True)

SC = bpy.data.scenes.get("Home3D") or bpy.data.scenes.new("Home3D")


def V(x, y, z):
    return Vector((x / 1000.0, -y / 1000.0, z / 1000.0))


def coll(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
    if c.name not in SC.collection.children:
        SC.collection.children.link(c)
    return c


def clear_coll(name):
    c = coll(name)
    for o in list(c.objects):
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if me and me.users == 0:
            bpy.data.meshes.remove(me)
    return c


# ---------------------------------------------------------------- textures
def _noise(h, w, cy, cx, rng):
    g = rng.random((cy, cx))
    g = np.pad(g, ((0, 1), (0, 1)), mode="wrap")
    uy = np.arange(h) * cy / h
    ux = np.arange(w) * cx / w
    iy, ix = uy.astype(int), ux.astype(int)
    fy, fx = uy - iy, ux - ix
    fy = (fy * fy * (3 - 2 * fy))[:, None]
    fx = (fx * fx * (3 - 2 * fx))[None, :]
    a = g[iy][:, ix]; b = g[iy][:, ix + 1]
    c = g[iy + 1][:, ix]; d = g[iy + 1][:, ix + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(h, w, cy, cx, octaves, seed):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w)); amp = 1.0; tot = 0.0
    for o in range(octaves):
        out += _noise(h, w, cy * 2 ** o, cx * 2 ** o, rng) * amp
        tot += amp; amp *= 0.5
    return out / tot


def save_img(name, arr):
    path = TEX + "/" + name + ".jpg"
    h, w, _ = arr.shape
    img = bpy.data.images.get(name + "_gen")
    if img is None or img.size[0] != w:
        img = bpy.data.images.new(name + "_gen", w, h)
    rgba = np.concatenate([np.clip(arr, 0, 1), np.ones((h, w, 1))], axis=2)[::-1]
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "JPEG"
    img.save()
    return path


def marble(name, base, vein, seed, n=1024, veins=2, strength=0.55, cloud=0.08):
    Y, X = np.mgrid[0:n, 0:n] / n
    t = fbm(n, n, 4, 4, 5, seed)
    s = np.sin(2 * np.pi * (veins * X + 1 * Y) + 7.0 * t)
    v = np.clip(1 - np.abs(s) / 0.07, 0, 1) ** 2
    s2 = np.sin(2 * np.pi * (1 * X - 2 * Y) + 9.0 * fbm(n, n, 4, 4, 5, seed + 7))
    v2 = np.clip(1 - np.abs(s2) / 0.035, 0, 1) ** 2 * 0.5
    c = fbm(n, n, 3, 3, 4, seed + 3)
    m = np.clip(v + v2, 0, 1)[..., None] * strength
    col = np.array(base)[None, None] * (1 - cloud * c[..., None])
    col = col * (1 - m) + np.array(vein)[None, None] * m
    return save_img(name, col)


def walnut(name, seed, n=1024):
    Y, X = np.mgrid[0:n, 0:n] / n
    warp = fbm(n, n, 2, 2, 3, seed)
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (14 * Y + 2.5 * warp))
    streak = fbm(n, n, 64, 3, 3, seed + 5)  # fine grain along X
    k = np.clip(0.55 * rings + 0.45 * streak, 0, 1)[..., None]
    dark = np.array([0.20, 0.11, 0.06]); light = np.array([0.42, 0.26, 0.15])
    return save_img(name, dark * (1 - k) + light * k)


def sintered(name, seed, n=1024):
    """Sintered stone: fine even grain, faint soft veins, satin look."""
    rng = np.random.default_rng(seed)
    Y, X = np.mgrid[0:n, 0:n] / n
    t = fbm(n, n, 3, 3, 5, seed)
    s1 = np.sin(2 * np.pi * (1 * X + 1 * Y) + 5.0 * t)
    v = np.clip(1 - np.abs(s1) / 0.12, 0, 1) ** 3 * 0.35
    cloud = fbm(n, n, 6, 6, 4, seed + 2)
    grain = rng.random((n, n)) * 0.035
    base = np.array([0.74, 0.735, 0.72])
    col = base[None, None] * (1 - 0.05 * cloud[..., None] - grain[..., None]) - 0.18 * v[..., None]
    return save_img(name, col)


def wall_tile(name, seed, n=1024):
    """Grey marble-look 600 x 1200 wall tiles; the image spans 1.2 m x 1.2 m (2 tiles wide)."""
    Y, X = np.mgrid[0:n, 0:n] / n
    t = fbm(n, n, 4, 4, 5, seed)
    s1 = np.sin(2 * np.pi * (1 * X + 2 * Y) + 6.0 * t)
    v = np.clip(1 - np.abs(s1) / 0.05, 0, 1) ** 2 * 0.5
    c = fbm(n, n, 3, 3, 4, seed + 3)
    base = np.array([0.74, 0.74, 0.73])
    col = base[None, None] * (1 - 0.07 * c[..., None]) * (1 - 0.18 * v[..., None]) + 0.18 * v[..., None]
    g = 3
    col[:, :g] = col[:, -g:] = 0.84
    col[:, n // 2 - g // 2:n // 2 + g // 2 + 1] = 0.84
    col[:g, :] = col[-g:, :] = 0.84
    return save_img(name, col)


def wood_grey(name, seed, n=1024):
    Y, X = np.mgrid[0:n, 0:n] / n
    warp = fbm(n, n, 2, 2, 3, seed)
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (5 * Y + 0.3 * warp))
    streak = fbm(n, n, 128, 2, 3, seed + 5)
    k = np.clip(0.35 * rings + 0.65 * streak, 0, 1)[..., None]
    dark = np.array([0.20, 0.17, 0.15]); light = np.array([0.36, 0.31, 0.27])
    return save_img(name, dark * (1 - k) + light * k)


def oak(name, seed, n=1024):
    Y, X = np.mgrid[0:n, 0:n] / n
    warp = fbm(n, n, 2, 2, 3, seed)
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (6 * Y + 0.35 * warp))
    streak = fbm(n, n, 128, 2, 3, seed + 5)
    k = np.clip(0.3 * rings + 0.7 * streak, 0, 1)[..., None]
    dark = np.array([0.66, 0.52, 0.36]); light = np.array([0.84, 0.72, 0.55])
    return save_img(name, dark * (1 - k) + light * k)


# ---------------------------------------------------------------- materials
def _sock(node, ident):
    return next(s for s in node.inputs if s.identifier == ident)


def mat(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, emit=None, estr=1.0, tex=None, alpha=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    for n in [n for n in nt.nodes if n.type == "TEX_IMAGE"]:
        nt.nodes.remove(n)
    _sock(b, "Base Color").default_value = (*color, 1)
    _sock(b, "Roughness").default_value = rough
    _sock(b, "Metallic").default_value = metal
    if emit:
        _sock(b, "Emission Color").default_value = (*emit, 1)
        _sock(b, "Emission Strength").default_value = estr
    else:
        _sock(b, "Emission Strength").default_value = 0.0
    if tex:
        img = bpy.data.images.load(tex, check_existing=True)
        img.reload()
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        nt.links.new(tn.outputs["Color"], _sock(b, "Base Color"))
    if alpha is not None:
        _sock(b, "Alpha").default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            m.blend_method = "BLEND"
    return m


def build_materials():
    marble("marble_white", (0.93, 0.92, 0.90), (0.62, 0.62, 0.63), 11)
    marble("marble_taupe", (0.62, 0.56, 0.51), (0.80, 0.76, 0.71), 21, veins=3, strength=0.45, cloud=0.15)
    marble("marble_runner", (0.36, 0.31, 0.27), (0.50, 0.45, 0.40), 31, veins=2, strength=0.35, cloud=0.12)
    walnut("walnut", 41)
    oak("oak", 51)
    wall_tile("tile_grey", 61)
    sintered("sintered", 81)
    wood_grey("wood_grey", 71)
    M = {}
    M["front"] = mat("Cabinet white", (0.80, 0.77, 0.71), 0.55)
    M["gap"] = mat("Cabinet gap", (0.18, 0.18, 0.18), 0.8)
    M["front_base"] = mat("Cabinet base", (0.47, 0.49, 0.50), 0.55)   # V2: lower cabinets (two-tone; colour set in the viewer)
    M["plinth"] = mat("Aluminium plinth", (0.60, 0.61, 0.62), 0.35, 1.0)   # V2: water-proof kick plate instead of laminate
    M["counter"] = mat("Sintered stone", rough=0.32, tex=TEX + "/sintered.jpg")
    M["walnut"] = mat("Walnut", rough=0.45, tex=TEX + "/walnut.jpg")
    M["oak"] = mat("Light oak", rough=0.5, tex=TEX + "/oak.jpg")
    M["grain"] = mat("Grain", (0.62, 0.48, 0.30), 0.9)
    M["walltile"] = mat("Grey marble wall tile", rough=0.25, tex=TEX + "/tile_grey.jpg")
    M["vanity"] = mat("Vanity wood", rough=0.55, tex=TEX + "/wood_grey.jpg")
    M["ceramic"] = mat("Ceramic white", (0.86, 0.86, 0.85), 0.08)
    M["chrome"] = mat("Chrome", (0.9, 0.9, 0.92), 0.08, 1.0)
    M["mirror"] = mat("Mirror", (0.62, 0.68, 0.70), 0.06, 0.35)
    M["doorleaf"] = mat("Door leaf", (0.62, 0.60, 0.57), 0.5)
    M["greylam"] = mat("Grey laminate", (0.2, 0.2, 0.2), 0.45)
    M["brass"] = mat("Burner brass", (0.55, 0.42, 0.22), 0.4, 1.0)
    M["beige"] = mat("Beige handle", (0.62, 0.45, 0.30), 0.5)
    M["blackplastic"] = mat("Black plastic", (0.018, 0.018, 0.02), 0.45)
    M["towel"] = mat("Tea towel", (0.30, 0.42, 0.55), 0.95)
    M["pvcwhite"] = mat("White PVC", (0.84, 0.84, 0.82), 0.35)
    M["sinkblack"] = mat("Black granite sink", (0.018, 0.018, 0.02), 0.35)
    M["pvc"] = mat("PVC pipe", (0.16, 0.17, 0.18), 0.45)
    M["interior"] = mat("Cabinet interior", rough=0.75, tex=TEX + "/laminate_grey.jpg")   # from the laminate sample photo
    M["tray"] = M["interior"]   # drawer boxes in the same grey laminate
    M["fridgein"] = mat("Fridge liner", (0.88, 0.88, 0.88), 0.35)
    M["splash"] = mat("Grey glass", (0.40, 0.40, 0.41), 0.06)
    M["steel"] = mat("Steel", (0.75, 0.75, 0.76), 0.28, 1.0)
    M["blackglass"] = mat("Black glass", (0.012, 0.012, 0.014), 0.08)
    M["iron"] = mat("Cast iron", (0.04, 0.04, 0.04), 0.6, 0.6)
    M["led"] = mat("LED strip", (1, 0.9, 0.7), 0.5, emit=(1.0, 0.82, 0.55), estr=6.0)
    M["fridge"] = mat("Fridge black gloss", (0.012, 0.012, 0.014), 0.08, 0.3)
    M["washer"] = mat("Washer white", (0.86, 0.86, 0.86), 0.3)
    M["washerdoor"] = mat("Washer door glass", (0.02, 0.02, 0.025), 0.05)
    M["display"] = mat("Display", (0.05, 0.05, 0.05), 0.2, emit=(0.6, 0.75, 1.0), estr=1.5)
    M["light"] = mat("Ceiling diffuser", (1, 1, 1), 0.4, emit=(1.0, 0.95, 0.88), estr=4.0)
    M["gold"] = mat("Gold rim", (0.83, 0.62, 0.30), 0.3, 1.0)
    M["tabletop"] = mat("Marble taupe", rough=0.2, tex=TEX + "/marble_taupe.jpg")
    M["runner"] = mat("Marble runner", rough=0.25, tex=TEX + "/marble_runner.jpg")
    M["blackmetal"] = mat("Black metal", (0.02, 0.02, 0.02), 0.45, 0.7)
    M["leather_black"] = mat("Leather black", (0.022, 0.024, 0.03), 0.55)
    M["leather_taupe"] = mat("Leather taupe", (0.17, 0.14, 0.11), 0.6)
    M["shelf"] = mat("Shelf white", (0.85, 0.85, 0.84), 0.5)
    M["canvas"] = mat("Canvas edge", (0.85, 0.84, 0.82), 0.8)
    M["painting"] = mat("Painting", rough=0.7, tex=TEX + "/painting.jpg")
    M["clockrim"] = mat("Clock rim", (0.80, 0.70, 0.52), 0.45)
    M["clockface"] = mat("Clock face", (0.92, 0.92, 0.90), 0.5)
    M["fanguard"] = mat("Fan guard", (0.02, 0.02, 0.02), 0.5, alpha=0.45)
    M["pot"] = mat("Pot white", (0.9, 0.9, 0.88), 0.3)
    M["flower"] = mat("Flower orange", (0.95, 0.45, 0.06), 0.6)
    M["leaf"] = mat("Leaf", (0.12, 0.35, 0.10), 0.6)
    M["red"] = mat("Item red", (0.6, 0.06, 0.06), 0.5)
    M["blue"] = mat("Item blue", (0.06, 0.2, 0.5), 0.5)
    M["teal"] = mat("Item teal", (0.1, 0.45, 0.45), 0.4)
    M["clear"] = mat("Bottle", (0.6, 0.75, 0.85), 0.1, alpha=0.5)
    return M


# ---------------------------------------------------------------- piece builder
class Piece:
    def __init__(self, name, col, local=False):
        self.name, self.col, self.local = name, col, local
        self.bm = bmesh.new()
        self.mats = []

    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def _merge(self, tmp, m, uvscale=None, recalc=True):
        uv = tmp.loops.layers.uv.verify()
        if recalc:
            bmesh.ops.recalc_face_normals(tmp, faces=list(tmp.faces))
        idx = self.mi(m)
        for f in tmp.faces:
            f.material_index = idx
            if uvscale:
                n = f.normal
                ax = max(range(3), key=lambda i: abs(n[i]))
                for l in f.loops:
                    c = l.vert.co
                    a, b = [(c.y, c.z), (c.x, c.z), (c.x, c.y)][ax]
                    l[uv].uv = (a / uvscale, b / uvscale)
        me = bpy.data.meshes.new("_tmp")
        tmp.to_mesh(me)
        tmp.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    def box(self, x0, x1, y0, y1, z0, z1, m, bevel=0.0, uv=None):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        sx, sy, sz = (x1 - x0) / 1000, (y1 - y0) / 1000, (z1 - z0) / 1000
        c = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        for v in tmp.verts:
            v.co = Vector((v.co.x * sx + c.x, v.co.y * sy + c.y, v.co.z * sz + c.z))
        if bevel > 0:
            b = min(bevel, (x1 - x0) * 0.45, (y1 - y0) * 0.45, (z1 - z0) * 0.45) / 1000
            bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=b, segments=2, profile=0.5,
                            affect="EDGES", clamp_overlap=True)
        self._merge(tmp, m, uv)

    def rbox(self, x0, x1, y0, y1, z0, z1, m, radius, segs=6, uv=None):
        """Box whose vertical edges are rounded (table tops)."""
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        sx, sy, sz = (x1 - x0) / 1000, (y1 - y0) / 1000, (z1 - z0) / 1000
        c = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        for v in tmp.verts:
            v.co = Vector((v.co.x * sx + c.x, v.co.y * sy + c.y, v.co.z * sz + c.z))
        vert = [e for e in tmp.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6]
        bmesh.ops.bevel(tmp, geom=vert, offset=radius / 1000, segments=segs, profile=0.5,
                        affect="EDGES", clamp_overlap=True)
        self._merge(tmp, m, uv)

    def cyl(self, c, r, h0, h1, m, axis="z", segs=24, r2=None, smooth=True):
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=segs,
                              radius1=r / 1000, radius2=(r if r2 is None else r2) / 1000,
                              depth=abs(h1 - h0) / 1000)
        if smooth:
            for f in tmp.faces:
                f.smooth = abs(f.normal.z) < 0.9
        mid = (h0 + h1) / 2000
        if h1 < h0:
            for v in tmp.verts:
                v.co.z = -v.co.z
        for v in tmp.verts:
            x, y, z = v.co
            if axis == "z":
                v.co = Vector((c[0] / 1000 + x, -c[1] / 1000 + y, mid + z))
            elif axis == "x":
                v.co = Vector((mid + z, -c[0] / 1000 + y, c[1] / 1000 + x))
            else:
                v.co = Vector((c[0] / 1000 + x, -mid - z, c[1] / 1000 + y))
        self._merge(tmp, m)

    def arc(self, cx, cy, r0, r1, a0, a1, z0, zf, m, segs=18):
        tmp = bmesh.new()
        rows = []
        for i in range(segs + 1):
            a = math.radians(a0 + (a1 - a0) * i / segs)
            z1 = zf(math.degrees(a))
            ring = [tmp.verts.new(V(cx + r * math.cos(a), cy + r * math.sin(a), z))
                    for (r, z) in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))]
            rows.append(ring)
        for i in range(segs):
            A, B = rows[i], rows[i + 1]
            for k in range(4):
                k2 = (k + 1) % 4
                f = tmp.faces.new((A[k], A[k2], B[k2], B[k]))
                f.smooth = k in (1, 3)
        tmp.faces.new(rows[0]); tmp.faces.new(rows[-1])
        self._merge(tmp, m)

    def prism_xz(self, pts, y0, y1, m):
        tmp = bmesh.new()
        A = [tmp.verts.new(V(x, y0, z)) for x, z in pts]
        B = [tmp.verts.new(V(x, y1, z)) for x, z in pts]
        tmp.faces.new(A); tmp.faces.new(B[::-1])
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            tmp.faces.new((A[i], A[j], B[j], B[i]))
        self._merge(tmp, m)

    def quad(self, pts, m, uvs):
        tmp = bmesh.new()
        uv = tmp.loops.layers.uv.verify()
        f = tmp.faces.new([tmp.verts.new(V(*p)) for p in pts])
        for l, t in zip(f.loops, uvs):
            l[uv].uv = t
        self._merge(tmp, m, recalc=False)

    def finish(self, loc=None, rot=0.0, origin=None, tilt=0.0):
        me = bpy.data.meshes.get(self.name)
        if me:
            me.name = self.name + "_old"
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        self.col.objects.link(ob)
        if loc is not None:  # built around a local origin, placed in the house
            ob.location = V(loc[0], loc[1], loc[2] if len(loc) > 2 else 0)
            ob.rotation_euler.z = math.radians(rot)
            ob.rotation_euler.x = math.radians(tilt)   # positive leans the top towards +y (south)
        else:  # built in house coordinates: move origin to bottom-centre
            xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]
            zs = [v.co.z for v in me.vertices]
            o = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
            if origin is not None:
                o = V(*origin)
            for v in me.vertices:
                v.co -= o
            ob.location = o
        return ob


# ---------------------------------------------------------------- kitchen
# ---------------------------------------------------------------- openable fronts
# Every door / drawer is its own object with glTF extras the web viewer reads:
#   kind = "door" | "drawer", (nx, nz) = outward normal, (tx, tz) = hinge -> door centre.
# House x/y map straight onto three.js x/z, so the vectors need no conversion.
_count = {}


def _name(prefix, kind):
    k = prefix + kind
    _count[k] = _count.get(k, 0) + 1
    return "%s_%s_%02d" % (prefix, kind, _count[k])


def carcass(p, M, x0, x1, y0, y1, z0, z1, face, mat=None, shelves=1, bottom=True, top=True, sides_z1=None):
    """Hollow cabinet box open on one side ('+x', '+y' or '-y')."""
    T = 18
    m = mat or M["interior"]
    if bottom:
        p.box(x0, x1, y0, y1, z0, z0 + T, m, uv=0.5)
    if top:
        p.box(x0, x1, y0, y1, z1 - T, z1, m, uv=0.5)
    if face == "+x":
        zs = sides_z1 or z1
        p.box(x0, x0 + T, y0, y1, z0, zs, m, uv=0.5)
        p.box(x0, x1, y0, y0 + T, z0, zs, m, uv=0.5); p.box(x0, x1, y1 - T, y1, z0, zs, m, uv=0.5)
    else:
        back = (y0, y0 + T) if face == "+y" else (y1 - T, y1)
        p.box(x0, x1, back[0], back[1], z0, z1, m, uv=0.5)
        p.box(x0, x0 + T, y0, y1, z0, z1, m, uv=0.5); p.box(x1 - T, x1, y0, y1, z0, z1, m, uv=0.5)
    for k in range(1, shelves + 1):
        z = z0 + (z1 - z0) * k / (shelves + 1)
        if face == "+x":
            p.box(x0 + T, x1 - 30, y0 + T, y1 - T, z - 9, z + 9, m, uv=0.5)
        elif face == "+y":
            p.box(x0 + T, x1 - T, y0 + T, y1 - 30, z - 9, z + 9, m, uv=0.5)
        else:
            p.box(x0 + T, x1 - T, y0 + 30, y1 - T, z - 9, z + 9, m, uv=0.5)


def _tray(p, M, x0, x1, y0, y1, z0, z1, n, depth, m):
    zt = z0 + (z1 - z0) * 0.72
    T = 12
    if abs(n[0]) > 0.5:
        xf = x0 if n[0] > 0 else x1
        xb = xf - depth * n[0]
        X0, X1 = sorted((xf, xb)); ya, yb = y0 + 30, y1 - 30
        p.box(X0, X1, ya, yb, z0 + 20, z0 + 20 + T, m, uv=0.5)
        p.box(X0, X1, ya, ya + T, z0 + 20, zt, m, uv=0.5); p.box(X0, X1, yb - T, yb, z0 + 20, zt, m, uv=0.5)
        p.box(min(xb, xb + T * n[0]), max(xb, xb + T * n[0]), ya, yb, z0 + 20, zt, m, uv=0.5)
    else:
        yf = y0 if n[1] > 0 else y1
        yb = yf - depth * n[1]
        Y0, Y1 = sorted((yf, yb)); xa, xb = x0 + 30, x1 - 30
        p.box(xa, xb, Y0, Y1, z0 + 20, z0 + 20 + T, m, uv=0.5)
        p.box(xa, xa + T, Y0, Y1, z0 + 20, zt, m, uv=0.5); p.box(xb - T, xb, Y0, Y1, z0 + 20, zt, m, uv=0.5)
        p.box(xa, xb, min(yb, yb + T * n[1]), max(yb, yb + T * n[1]), z0 + 20, zt, m, uv=0.5)


def front(C, M, prefix, x0, x1, y0, y1, z0, z1, kind, n, hinge=None, mat="front",
          extra=None, depth=440, tray="tray"):
    p = Piece(_name(prefix, kind), C)
    if mat == "front" and z1 <= 900:      # V2 two-tone: everything below the worktop
        mat = "front_base"
    p.box(x0, x1, y0, y1, z0, z1, M[mat], bevel=1.5, uv=0.9)
    if mat in ("front", "front_base"):   # inner face of cabinet doors / drawer fronts in the grey laminate
        inset = 6
        if abs(n[0]) > 0.5:
            xi = x0 if n[0] > 0 else x1
            p.box(xi - 1.2 * n[0], xi, y0 + inset, y1 - inset, z0 + inset, z1 - inset, M["interior"], uv=0.5)
        else:
            yi = y0 if n[1] > 0 else y1
            p.box(x0 + inset, x1 - inset, yi - 1.2 * n[1], yi, z0 + inset, z1 - inset, M["interior"], uv=0.5)
    if extra:
        extra(p)
    if kind == "drawer" and tray:
        _tray(p, M, x0, x1, y0, y1, z0, z1, n, depth, M[tray])
    ob = p.finish(origin=(hinge[0], hinge[1], z0) if kind == "door" else None)
    ob["kind"] = kind
    ob["nx"], ob["nz"] = float(n[0]), float(n[1])
    if kind == "door":
        tx, ty = (x0 + x1) / 2 - hinge[0], (y0 + y1) / 2 - hinge[1]
        L = math.hypot(tx, ty)
        ob["tx"], ob["tz"] = tx / L, ty / L
    return ob


def fronts_west(C, M, prefix, xf0, xf1, y_a, y_b, z0, z1, rows=1, hinge_south=False, gap=2.5, extra_top=None):
    """Fronts on a run against the west wall, facing +x (east). extra_top(q, ya, yb, za) fills the top drawer."""
    ya, yb = sorted((y_a, y_b))
    h = (z1 - z0) / rows
    for r in range(rows):
        za, zb = z0 + r * h + gap, z0 + (r + 1) * h - gap
        if rows > 1:
            ex = (lambda q, a=ya, b=yb, z=za: extra_top(q, a, b, z)) if (extra_top and r == rows - 1) else None
            front(C, M, prefix, xf0, xf1, ya + gap, yb - gap, za, zb, "drawer", (1, 0), extra=ex)
        else:
            front(C, M, prefix, xf0, xf1, ya + gap, yb - gap, za, zb, "door", (1, 0),
                  hinge=(xf1, yb - gap if hinge_south else ya + gap))


def fronts_south(C, M, prefix, xa, xb, y0, y1, z0, z1, kind, hinge="left", gap=2.5, extra=None):
    """A front facing +y (south). hinge: 'left' = west edge, 'right' = east edge."""
    x0, x1 = xa + gap, xb - gap
    hp = (x0, y1) if hinge == "left" else (x1, y1)
    front(C, M, prefix, x0, x1, y0, y1, z0 + gap, z1 - gap, kind, (0, 1), hinge=hp if kind == "door" else None,
          extra=extra)


def cutlery_insert(q, M, x0, x1, y0, y1, zb):
    """White cutlery tray with compartments and utensils, sitting on a drawer bottom at zb."""
    q.box(x0, x1, y0, y1, zb, zb + 4, M["pot"])
    n = 5
    w = (x1 - x0) / n
    for k in range(n + 1):
        x = x0 + k * w
        q.box(x - 3, x + 3, y0, y1, zb, zb + 50, M["pot"])
    q.box(x0, x1, y0, y0 + 6, zb, zb + 50, M["pot"]); q.box(x0, x1, y1 - 6, y1, zb, zb + 50, M["pot"])
    for k in range(n):                                   # utensils lying lengthways in each compartment
        cx = x0 + k * w + w / 2
        for j in range(3):
            ux = cx - w / 4 + j * (w / 4)
            q.box(ux - 9, ux + 9, y0 + 40, y1 - 40 - k * 15, zb + 4, zb + 10, M["steel"])
            if k % 2 == 0:                               # spoon / ladle bowls
                q.cyl((ux, y0 + 55), 18, zb + 4, zb + 12, M["steel"], segs=12)


def dish_rack(p, M, x0, x1, y0, y1, z, plates=True):
    """Stainless wire dish rack: rim frame, cross rods, and plate dividers or cup rails."""
    r = 3
    for xx in (x0, x1):
        p.cyl((xx, z), r, y0, y1, M["steel"], axis="y", segs=6, smooth=False)
    for yy in (y0, y1):
        p.cyl((yy, z), r, x0, x1, M["steel"], axis="x", segs=6, smooth=False)
    y = y0 + 40
    while y < y1 - 20:
        p.cyl((y, z - 4), 2, x0, x1, M["steel"], axis="x", segs=5, smooth=False)
        y += 45
    if plates:
        y = y0 + 30
        while y < y1 - 20:
            for xx in (x0 + 60, x1 - 60):
                p.cyl((xx, y), 2.2, z, z + 150, M["steel"], segs=5, smooth=False)
            y += 32
    else:
        for xx in (x0 + 40, (x0 + x1) / 2, x1 - 40):
            p.cyl((xx, z + 60), 2.5, y0, y1, M["steel"], axis="y", segs=5, smooth=False)
        for yy in (y0, y1):
            for xx in (x0, x1):
                p.cyl((xx, yy), 3, z, z + 60, M["steel"], segs=5, smooth=False)
    # a few plates / bowls so it reads as a drying rack
    if plates:
        for k in range(5):
            yc = y0 + 120 + k * 48
            p.cyl((yc, z + 110), 110, (x0 + x1) / 2 - 6, (x0 + x1) / 2 + 6, M["pot"], axis="y", segs=24)
    else:
        for k in range(3):
            p.cyl(((x0 + x1) / 2, y0 + 150 + k * 170), 65, z + 4, z + 70, M["pot"], r2=45, segs=20)


def sauce_pullout(C, M, xf0, xf1, ya, yb, z0, z1):
    """Narrow full-height pull-out with two wire basket levels (bottles, sauces)."""
    g = 2.5
    Y0, Y1 = ya + g, yb - g
    XB = xf0 - 480

    def baskets(q):
        for zl in (z0 + 70, z0 + 430):
            q.box(XB, xf0, Y0 + 15, Y1 - 15, zl, zl + 4, M["steel"])
            for yy in (Y0 + 15, Y1 - 15):
                q.cyl((yy, zl + 70), 4, XB, xf0, M["steel"], axis="x", segs=6, smooth=False)
            q.cyl((Y0 + 15, zl + 35), 3, XB, xf0, M["steel"], axis="x", segs=6, smooth=False)
            q.cyl((Y1 - 15, zl + 35), 3, XB, xf0, M["steel"], axis="x", segs=6, smooth=False)
            q.box(XB, XB + 4, Y0 + 15, Y1 - 15, zl, zl + 80, M["steel"])
            cols = (M["red"], M["clear"], M["teal"], M["flower"])
            for k, xb in enumerate((XB + 60, XB + 170, XB + 280, XB + 390)):
                h = 190 if k % 2 == 0 else 150
                q.cyl((xb, (Y0 + Y1) / 2), 32, zl + 4, zl + 4 + h, cols[k], segs=14)
                q.cyl((xb, (Y0 + Y1) / 2), 13, zl + 4 + h, zl + 4 + h + 35, cols[k], segs=10)
        for (xx, yy) in ((XB + 2, Y0 + 15), (XB + 2, Y1 - 15)):
            q.cyl((xx, yy), 5, z0 + 60, z1 - 80, M["steel"], segs=8)

    front(C, M, "k_sauce", xf0, xf1, Y0, Y1, z0 + g, z1 - g, "drawer", (1, 0), extra=baskets, tray=None)


def plates_and_bowls(q, ya, yb, za):
    """Stacks of white plates and bowls standing in a deep drawer (drawer bottom at za + 32)."""
    M = _M
    zb = za + 32
    for (cx, cy, r, n) in ((560, ya + 190, 135, 8), (560, ya + 480, 110, 7)):          # dinner + side plates
        for k in range(n):
            q.cyl((cx, cy), r, zb + k * 14, zb + k * 14 + 10, M["pot"], r2=r - 18, segs=28)
    for (cx, cy) in ((470, yb - 180), (650, yb - 180), (560, yb - 330)):                  # bowl stacks
        for k in range(4):
            q.cyl((cx, cy), 72, zb + k * 22, zb + k * 22 + 55, M["pot"], r2=48, segs=24)


def ceiling_light(col, M, name, x, y, w=None, d=None, surface=False):
    """Round flush light, or a big rectangular LED panel when w x d (mm) are given.
    surface=True: surface-mounted panel with a deeper white box frame and a wider border (kitchen, 2026-12-03)."""
    p = Piece(name, col)
    if w and surface:
        p.box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, 2540, 2600, M["ceramic"], bevel=4)   # 60 mm deep white frame
        p.box(x - w / 2 + 35, x + w / 2 - 35, y - d / 2 + 35, y + d / 2 - 35, 2536, 2541, M["light"])
    elif w:
        p.box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, 2555, 2600, M["ceramic"], bevel=6)   # slim white frame
        p.box(x - w / 2 + 25, x + w / 2 - 25, y - d / 2 + 25, y + d / 2 - 25, 2550, 2556, M["light"])
    else:
        p.cyl((x, y), 240, 2585, 2600, M["gold"], segs=40)
        p.cyl((x, y), 230, 2540, 2585, M["light"], segs=40)
    p.finish()


def build_kitchen(M):
    C = clear_coll("kitchen")
    _count.clear()
    # ---- west wall run: x 200..800, y 2510..6850 (washer at the north end)
    p = Piece("obs_kitchen_run", C)
    Y0, Y1 = 2592, 6850
    p.box(200, 750, Y0, Y1, 0, 100, M["plinth"])
    p.box(200, 800, Y0, Y0 + 18, 100, 870, M["front_base"])  # end panel by the washer
    mods = [6850, 6230, 5730, 5510, 5010, 4520, 3530, 2610]   # last module: one wide under-sink cupboard
    rows = [1, 3, 1, 1, 1, 2, 1]
    for i, r in enumerate(rows):
        ya, yb = sorted((mods[i], mods[i + 1]))
        carcass(p, M, 200, 780, ya, yb, 100, 870, "+x", shelves=0 if i in (2, 6) else (1 if r == 1 else 0),
                top=i != 6, sides_z1=630 if i == 6 else None)
        if i == 2:
            sauce_pullout(C, M, 782, 800, ya, yb, 100, 870)
        elif i == 6:   # under the sink: one open cupboard, pair of doors opening left and right
            mid = (ya + yb) / 2
            front(C, M, "k_base", 782, 800, ya + 2.5, mid - 1.5, 102.5, 867.5, "door", (1, 0), hinge=(800, ya + 2.5))
            front(C, M, "k_base", 782, 800, mid + 1.5, yb - 2.5, 102.5, 867.5, "door", (1, 0), hinge=(800, yb - 2.5))
        else:
            fronts_west(C, M, "k_base", 782, 800, ya, yb, 100, 870, rows=r,
                        hinge_south=(i in (0, 3)),   # under the hob (i 3, 4): hinges on the outer edges, opening as a pair
                        extra_top=plates_and_bowls if i == 5 else None)
    # countertop with the sink opening (sink y 2770..3570, x 300..750)
    S0, S1 = 2770, 3570
    for (ya, yb) in ((Y0, S0), (S1, Y1)):
        p.box(200, 820, ya, yb, 870, 900, M["counter"], bevel=1.5, uv=1.2)
    p.box(200, 300, S0, S1, 870, 900, M["counter"], uv=1.2)
    p.box(750, 820, S0, S1, 870, 900, M["counter"], uv=1.2)
    # black undermount sink: the bowl sits below the worktop, so the stone edge steps down into it
    p.box(282, 768, S0 - 18, S1 + 18, 640, 660, M["sinkblack"])
    p.box(282, 300, S0 - 18, S1 + 18, 660, 870, M["sinkblack"]); p.box(750, 768, S0 - 18, S1 + 18, 660, 870, M["sinkblack"])
    p.box(282, 768, S0 - 18, S0, 660, 870, M["sinkblack"]); p.box(282, 768, S1, S1 + 18, 660, 870, M["sinkblack"])
    p.box(300, 750, S0, S1, 660, 662, M["sinkblack"])
    p.cyl((525, 3170), 42, 662, 665, M["chrome"], segs=24)
    p.cyl((525, 3170), 30, 665, 667, M["iron"], segs=24)
    # plumbing in the under-sink cabinet: tailpiece, P-trap into the wall, angle valves + hoses
    p.cyl((525, 3170), 24, 640, 380, M["pvc"])                                   # tailpiece
    p.cyl((3170, 380), 24, 525, 380, M["pvc"], axis="x")                         # U-bend
    p.cyl((380, 3170), 24, 380, 520, M["pvc"])
    p.cyl((3170, 520), 24, 380, 218, M["pvc"], axis="x")                         # out to the wall
    for (x, y, z) in ((525, 3170, 380), (380, 3170, 380), (380, 3170, 520)):
        p.cyl((x, y), 28, z - 26, z + 26, M["pvc"], segs=14)
    p.cyl((525, 3170), 34, 600, 625, M["pvc"], segs=16)                          # slip nut
    for yv in (3360, 3480):                                                       # angle valves + braided hoses
        p.cyl((yv, 450), 10, 218, 268, M["chrome"], axis="x")
        p.box(258, 282, yv - 16, yv + 16, 432, 468, M["chrome"], bevel=3)
        p.box(262, 278, yv - 7, yv + 7, 468, 500, M["chrome"])
        p.cyl((270, yv), 10, 500, 868, M["steel"], segs=10)
    # hand soap pump bottle beside the tap
    p.cyl((255, 3300), 34, 900, 1050, M["clear"], segs=20)
    p.cyl((255, 3300), 30, 905, 1020, M["flower"], segs=20)
    p.cyl((255, 3300), 14, 1050, 1080, M["pot"], segs=14)
    p.box(255, 300, 3294, 3306, 1068, 1078, M["pot"])
    # tall gooseneck tap
    p.cyl((250, 3420), 28, 900, 930, M["steel"])
    p.cyl((250, 3420), 16, 930, 1310, M["steel"])
    p.cyl((3420, 1310), 14, 236, 420, M["steel"], axis="x")
    p.cyl((420, 3420), 16, 1300, 1225, M["steel"])
    p.box(240, 300, 3460, 3470, 1060, 1150, M["steel"])  # lever
    # roll-up stainless drying rack laid across the sink (rods bridge the bowl, beige silicone ends)
    rk = Piece("deco_sink_rack", C)
    RY0, RY1 = 2790, 3170   # right-hand end of the sink as you face it
    y = RY0 + 8
    while y < RY1 - 6:
        rk.cyl((y, 909), 6, 285, 765, M["steel"], axis="x", segs=8, smooth=True)
        y += 22
    rk.box(270, 290, RY0, RY1, 900, 914, M["beige"], bevel=3)
    rk.box(760, 780, RY0, RY1, 900, 914, M["beige"], bevel=3)
    for (gx, gy) in ((470, 2900), (600, 3030)):                                   # two glasses drying
        rk.cyl((gx, gy), 38, 915, 1010, M["clear"], r2=34, segs=20)
    rk.finish()

    # wooden chopping board on the worktop, left of the sink
    p.rbox(430, 760, 3700, 4120, 900, 922, M["oak"], 25, segs=4)
    p.box(470, 520, 4040, 4100, 922, 924, M["oak"])
    # knife block with five knives, against the backsplash beside the board
    p.rbox(225, 345, 4180, 4400, 900, 1120, M["blackplastic"], 18, segs=3)
    for k in range(5):
        y = 4215 + k * 38
        p.box(250 + (k % 2) * 30, 290 + (k % 2) * 30, y, y + 20, 1120, 1235 - k * 8, M["iron"], bevel=4)
        p.box(260 + (k % 2) * 30, 280 + (k % 2) * 30, y + 4, y + 16, 1235 - k * 8, 1245 - k * 8, M["steel"])

    # 3-burner gas hob: big wok burner in the middle, two small burners either side
    p.box(270, 770, 4570, 5430, 900, 908, M["blackglass"], bevel=2)
    for (yc, big) in ((4760, False), (5000, True), (5240, False)):
        R = 125 if big else 85            # pan support reach
        rb = 62 if big else 38            # burner
        xc = 490
        p.cyl((xc, yc), rb + 14, 908, 916, M["iron"], segs=24)
        p.cyl((xc, yc), rb, 916, 930, M["brass"], segs=24)
        p.cyl((xc, yc), rb * 0.72, 930, 938, M["iron"], segs=24)
        if big:
            p.cyl((xc, yc), rb * 0.38, 938, 944, M["brass"], segs=20)
        # cast-iron pan supports: four solid bars pointing in, plus a square frame
        for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a0, a1 = rb + 16, R
            if dx:
                xs = sorted((xc + dx * a0, xc + dx * a1))
                p.box(xs[0], xs[1], yc - 7, yc + 7, 908, 952, M["iron"])
            else:
                ys = sorted((yc + dy * a0, yc + dy * a1))
                p.box(xc - 7, xc + 7, ys[0], ys[1], 908, 952, M["iron"])
        for (x0b, x1b, y0b, y1b) in ((xc - R, xc + R, yc - R, yc - R + 12), (xc - R, xc + R, yc + R - 12, yc + R),
                                     (xc - R, xc - R + 12, yc - R, yc + R), (xc + R - 12, xc + R, yc - R, yc + R)):
            p.box(x0b, x1b, y0b, y1b, 908, 935, M["iron"])
        # control knob on the front edge of the glass
        p.cyl((725, yc), 22, 908, 930, M["iron"], segs=18)
        p.box(717, 733, yc - 4, yc + 4, 930, 934, M["steel"])
    p.finish()

    # ---- west wall: backsplash, wall cabinets, hood
    u = Piece("deco_kitchen_uppers", C)
    u.box(200, 206, 2640, 6850, 900, 1530, M["splash"])
    # slim cover strip above the glass, hiding the wiring for the strip lights and sockets
    u.box(200, 214, 2640, 6850, 1530, 1590, M["front"], bevel=1.5, uv=0.9)
    # over the hood: a small cabinet each side of the exhaust duct casing (DUCT0..DUCT1)
    DUCT0, DUCT1 = 4820, 5100
    # (ya, yb, underside z, depth, fronts, shelves); "pair" = two doors opening left and right
    secs = [(6850, 6163, 1590, 350, "single", 2),   # over the steamer: 3 rows
            (6163, 5475, 1590, 350, "single", 1),
            (5475, 4963, 1800, 350, "hood", 0), (4963, 4444, 1800, 350, "hood", 0),
            (4444, 3431, 1590, 350, "pair", 2),            # between hood and sink: one cabinet, no divider
            (3431, 2413, 1590, 350, "pair", 2)]            # over the sink, flush with its neighbours
    for i, (ya, yb, zb, d, kind, nshelf) in enumerate(secs):
        carcass(u, M, 200, 200 + d - 18, yb, ya, zb, 2600, "+x", shelves=nshelf)
        if kind == "hood":   # small shelf in the space beside the duct casing
            sy0, sy1 = (DUCT1, ya - 18) if i == 2 else (yb + 18, DUCT0)
            u.box(218, 200 + d - 30, sy0, sy1, 2191, 2209, M["interior"])
        if kind == "pair":
            mid = (ya + yb) / 2
            front(C, M, "k_wall", 200 + d - 18, 200 + d, yb + 2, mid - 2, zb + 2, 2598, "door", (1, 0),
                  hinge=(200 + d, yb + 2))
            front(C, M, "k_wall", 200 + d - 18, 200 + d, mid + 2, ya - 2, zb + 2, 2598, "door", (1, 0),
                  hinge=(200 + d, ya - 2))
        else:
            front(C, M, "k_wall", 200 + d - 18, 200 + d, yb + 2, ya - 2, zb + 2, 2598, "door", (1, 0),
                  hinge=(200 + d, ya - 2 if i % 2 == 0 else yb + 2))
        if zb < 1700:
            u.box(200 + d - 60, 200 + d - 30, yb + 20, ya - 20, zb - 6, zb, M["led"])
    # exhaust duct from the hood up to the ceiling, boxed in INSIDE the two cabinets over the hood
    # (hidden behind their doors; open them to see the casing with a small shelf each side)
    u.cyl((360, (DUCT0 + DUCT1) / 2), 75, 1800, 2560, M["steel"], segs=20)
    u.box(218, 500, DUCT0, DUCT0 + 18, 1818, 2582, M["interior"]); u.box(218, 500, DUCT1 - 18, DUCT1, 1818, 2582, M["interior"])
    u.box(482, 500, DUCT0, DUCT1, 1818, 2582, M["interior"])
    u.box(200, 580, 4510, 5410, 1680, 1800, M["blackglass"], bevel=2)
    u.box(260, 560, 4560, 5360, 1670, 1680, M["steel"])
    u.finish()

    # ---- two open shelves above the washer, from the over-sink cabinet to the window wall
    ws = Piece("deco_washer_shelves", C)
    for z in (1450, 1850):
        ws.box(200, 550, 1850, 2413, z - 25, z, M["greylam"], bevel=1.5)
    ws.finish().location.z += 0.165          # shelves raised with the flush over-sink cabinet

    # detergent on the lower shelf, a trailing Monstera adansonii in a pot on the upper shelf
    dg = Piece("deco_detergent", C)
    dg.rbox(240, 420, 1900, 2030, 1450, 1720, M["blue"], 25, segs=4)            # big detergent bottle
    dg.box(300, 360, 1915, 2015, 1720, 1760, M["blue"], bevel=6)
    dg.cyl((300, 1965), 22, 1720, 1745, M["pot"], segs=14)
    dg.rbox(240, 400, 2060, 2170, 1450, 1680, M["flower"], 22, segs=4)          # softener
    dg.cyl((320, 2115), 18, 1680, 1700, M["pot"], segs=12)
    dg.rbox(250, 430, 2220, 2380, 1450, 1560, M["pot"], 20, segs=4)             # pod tub
    dg.finish().location.z += 0.165
    st = Piece("deco_steamer", C)
    SX0, SX1, SY0, SY1, SZ = 300, 550, 6400, 6710, 900   # on the worktop above cabinet 1Y, by the fridge
    scx, scy = (SX0 + SX1) / 2, (SY0 + SY1) / 2
    st.rbox(SX0, SX1, SY0, SY1, SZ, SZ + 95, M["steel"], 30, segs=4)              # stainless base
    st.rbox(SX0 - 5, SX1 + 5, SY0 - 5, SY1 + 5, SZ + 85, SZ + 97, M["blackplastic"], 32, segs=4)
    st.box(SX1, SX1 + 16, scy - 20, scy + 20, SZ + 25, SZ + 65, M["blackplastic"], bevel=6)   # dial, facing the room
    st.rbox(SX0 + 15, SX1 - 15, SY0 + 15, SY1 - 15, SZ + 90, SZ + 235, M["clear"], 35, segs=4)
    st.rbox(SX0 + 25, SX1 - 25, SY0 + 25, SY1 - 25, SZ + 235, SZ + 365, M["clear"], 35, segs=4)
    st.rbox(SX0 + 20, SX1 - 20, SY0 + 20, SY1 - 20, SZ + 365, SZ + 390, M["clear"], 38, segs=4)
    st.cyl((scx, scy), 70, SZ + 265, SZ + 315, M["pot"], r2=45, segs=24)            # white bowl in the top tier
    st.cyl((scx, scy), 22, SZ + 390, SZ + 420, M["blackplastic"], segs=16)
    st.finish()

    pl = Piece("deco_monstera", C)
    pl.cyl((380, 2130), 95, 1850, 1990, M["pot"], r2=110, segs=24)              # pot
    pl.cyl((380, 2130), 92, 1975, 1985, M["iron"], segs=24)                      # soil
    import random as _r
    rng = _r.Random(7)
    for k in range(9):                                                           # leaves on top
        a = k * 40
        lx = 380 + math.cos(math.radians(a)) * rng.uniform(40, 110)
        ly = 2130 + math.sin(math.radians(a)) * rng.uniform(40, 110)
        lz = rng.uniform(2010, 2130)
        pl.cyl((lx, ly), rng.uniform(40, 60), lz, lz + 6, M["leaf"], segs=9, smooth=False)
        pl.cyl((lx, ly), 3, 1980, lz, M["leaf"], segs=5, smooth=False)
    for (vy, drop) in ((2180, 380),):                                             # one vine trailing over the edge
        pl.cyl((540, vy), 4, 1850 - drop, 1990, M["leaf"], segs=5, smooth=False)
        z = 1960
        while z > 1850 - drop:
            side = rng.choice((-1, 1))
            pl.box(546, 556, vy + side * 8, vy + side * 60, z - 35, z + 10, M["leaf"])
            z -= rng.uniform(70, 110)
    pl.finish().location.z += 0.165

    # ---- broom + dustpan standing upright in the gap between the washer and the window wall
    br = Piece("deco_broom", C, local=True)
    br.box(-130, 130, -27, 27, 20, 95, M["blue"], bevel=8)                      # broom head
    br.box(-122, 122, -22, 22, 0, 22, M["iron"])                                # bristles
    br.cyl((0, 0), 12, 95, 1250, M["steel"], segs=10)                           # handle
    br.cyl((0, 0), 15, 1250, 1280, M["red"], segs=10)
    br.finish(loc=(620, 1915, 0))
    dp = Piece("deco_dustpan", C, local=True)
    dp.box(-130, 130, 0, 110, 0, 40, M["red"], bevel=6)
    dp.box(-130, 130, 0, 15, 40, 140, M["red"], bevel=4)
    dp.cyl((0, 8), 11, 140, 880, M["steel"], segs=10)
    dp.finish(loc=(345, 1862, 0))

    # ---- 3-socket power point on the backsplash, at the far left end of the cooking side (facing the room)
    hs = Piece("deco_hob_sockets", C)
    for k in range(3):
        SY, SZ = 6580 + k * 88, 1420   # flush to the left end of the backsplash
        hs.box(206, 216, SY, SY + 86, SZ, SZ + 86, M["ceramic"], bevel=2)
        hs.box(216, 220, SY + 12, SY + 50, SZ + 18, SZ + 68, M["ceramic"], bevel=1)
        for (dy, dz, w2, h2) in ((22, 52, 6, 10), (16, 26, 10, 6), (34, 26, 10, 6)):
            hs.box(220, 221, SY + dy, SY + dy + w2, SZ + dz, SZ + dz + h2, M["iron"])
        hs.box(216, 221, SY + 58, SY + 76, SZ + 30, SZ + 56, M["ceramic"], bevel=1)
        hs.box(221, 222, SY + 64, SY + 70, SZ + 50, SZ + 54, M["red"])
    SY = 6580                                                                         # steamer plug in the first socket
    hs.box(220, 249, SY + 6, SY + 46, SZ + 14, SZ + 72, M["blackplastic"], bevel=5)
    hs.cyl((234, SY + 26), 4, 905, SZ + 14, M["blackplastic"], segs=8)               # cord down the backsplash
    hs.cyl((SY + 26, 905), 4, 234, 300, M["blackplastic"], axis="x", segs=8)          # into the back of the steamer
    hs.finish()

    # ---- twin switched socket on the west wall above the washer, washer plugged into the left one
    so = Piece("deco_washer_socket", C)
    SY, SZ = 2200, 1080
    so.box(200, 210, SY, SY + 146, SZ, SZ + 86, M["ceramic"], bevel=2)               # 2-gang plate
    for g in (0, 73):
        y0 = SY + g
        so.box(210, 213, y0 + 8, y0 + 44, SZ + 18, SZ + 68, M["ceramic"], bevel=1)
        for (dy, dz, w2, h2) in ((15, 52, 6, 10), (9, 26, 10, 6), (27, 26, 10, 6)):
            so.box(213, 214, y0 + dy, y0 + dy + w2, SZ + dz, SZ + dz + h2, M["iron"])
        so.box(210, 215, y0 + 50, y0 + 66, SZ + 30, SZ + 56, M["ceramic"], bevel=1)   # rocker switch
        so.box(215, 216, y0 + 55, y0 + 61, SZ + 50, SZ + 54, M["red"])                 # red "on" mark
    # washer plug in the left socket, cable dropping down behind the machine
    so.box(213, 243, SY + 6, SY + 46, SZ + 14, SZ + 72, M["pot"], bevel=5)
    so.box(243, 247, SY + 14, SY + 38, SZ + 24, SZ + 62, M["pot"], bevel=2)
    so.cyl((228, SY + 26), 5, 870, SZ + 14, M["pot"], segs=10)                        # cable down from the plug
    so.box(208, 233, SY + 21, SY + 31, 865, 875, M["pot"], bevel=3)                   # over the gap
    so.cyl((210, SY + 26), 5, 600, 870, M["pot"], segs=10)                            # down behind the washer
    so.finish()

    # ---- washer, north end of the run
    w = Piece("obs_washer", C)
    w.box(220, 800, 1980, 2580, 0, 850, M["washer"], bevel=12)
    w.box(800, 802, 1995, 2565, 770, 835, M["gap"])
    w.box(802, 804, 2320, 2410, 785, 820, M["display"])
    w.cyl((2280, 430), 205, 800, 812, M["steel"], axis="x", segs=40)
    w.cyl((2280, 430), 170, 812, 822, M["washerdoor"], axis="x", segs=40)
    w.cyl((2460, 800), 22, 804, 815, M["steel"], axis="x")
    w.finish()

    # ---- fridge against the south wall, facing north: single full-height door, dark red
    FX0, FX1, FY0, FY1, FH = 2000, 2600, 6140, 6790, 1850   # 60 mm air gap to the wall behind
    f = Piece("obs_fridge", C)
    carcass(f, M, FX0, FX1, FY0, FY1, 0, FH, "-y", mat=M["fridge"], shelves=0)
    f.box(FX0 + 18, FX1 - 18, FY1 - 50, FY1 - 18, 18, FH - 18, M["fridgein"])        # back liner
    f.box(FX0 + 18, FX0 + 30, FY0, FY1 - 18, 18, FH - 18, M["fridgein"])
    f.box(FX1 - 30, FX1 - 18, FY0, FY1 - 18, 18, FH - 18, M["fridgein"])
    f.box(FX0 + 18, FX1 - 18, FY0, FY1 - 18, 18, 60, M["fridgein"])
    f.box(FX0 + 18, FX1 - 18, FY0, FY1 - 18, FH - 60, FH - 18, M["fridgein"])
    f.box(FX0 + 18, FX1 - 18, FY0, FY1 - 18, 1262, 1300, M["fridgein"])          # divider: freezer above
    f.box(FX0 + 30, FX1 - 30, FY0 + 30, FY1 - 50, 1560, 1568, M["clear"])
    for z in (480, 760, 1010):
        f.box(FX0 + 30, FX1 - 30, FY0 + 30, FY1 - 50, z - 4, z + 4, M["clear"])
    f.box(FX0 + 40, FX1 - 40, FY0 + 40, FY1 - 60, 70, 300, M["clear"])                # crisper
    f.finish()

    def handle_v(z0, z1):
        def h(q):
            q.box(FX0 + 35, FX0 + 55, FY0 - 55, FY0 - 30, z0, z1, M["steel"])
            q.box(FX0 + 40, FX0 + 50, FY0 - 30, FY0 - 25, z0, z0 + 10, M["steel"])
            q.box(FX0 + 40, FX0 + 50, FY0 - 30, FY0 - 25, z1 - 10, z1, M["steel"])
        return h

    # top freezer door + bottom chiller door, both hinged on the east side
    front(C, M, "k_fridge", FX0 + 2, FX1 - 2, FY0 - 30, FY0, 1298, FH - 5, "door", (0, -1),
          hinge=(FX1 - 2, FY0 - 30), mat="fridge", extra=handle_v(1320, 1480))
    front(C, M, "k_fridge", FX0 + 2, FX1 - 2, FY0 - 30, FY0, 15, 1292, "door", (0, -1),
          hinge=(FX1 - 2, FY0 - 30), mat="fridge", extra=handle_v(980, 1260))

    # magnetic towel rack on the fridge's right side (west side panel, as seen from the front)
    tw = Piece("deco_fridge_towel_rack", C)
    Z = 1580   # bar at eye level
    for y in (6300, 6680):
        tw.box(FX0 - 8, FX0, y - 25, y + 25, Z - 23, Z + 27, M["iron"], bevel=2)   # magnet pads
        tw.box(FX0 - 45, FX0 - 8, y - 6, y + 6, Z - 8, Z + 7, M["steel"])          # arms
    tw.cyl((FX0 - 45, Z), 9, 6295, 6685, M["steel"], axis="y", segs=14)          # bar
    tw.box(FX0 - 58, FX0 - 50, 6370, 6610, Z - 300, Z + 8, M["towel"])           # towel hanging over it
    tw.box(FX0 - 40, FX0 - 32, 6370, 6610, Z - 200, Z + 8, M["towel"])
    tw.box(FX0 - 58, FX0 - 32, 6370, 6610, Z + 8, Z + 14, M["towel"])
    tw.finish()

    # Roborock Qrevo S dock (340 W x 487 D x 521 H mm) with the robot parked, right of the fridge (seen from the front)
    DX0, DX1, DY1 = 1620, 1960, 6850
    DY0 = DY1 - 487
    rd = Piece("obs_robot_dock", C)
    rd.box(DX0, DX1, DY0, DY1, 0, 22, M["iron"], bevel=4)                          # mop-wash base / ramp
    rd.box(DX0, DX1, DY1 - 290, DY1, 22, 521, M["blackplastic"], bevel=8)          # tower
    rd.box(DX0, DX1, DY0 + 40, DY1, 300, 521, M["blackplastic"], bevel=8)          # water tanks over the robot
    for k in range(8):                                                              # ribbed tank front
        x = DX0 + 25 + k * 40
        rd.box(x, x + 14, DY0 + 34, DY0 + 40, 330, 515, M["iron"])
    rd.box(DX0 + 30, DX1 - 30, DY0 + 36, DY0 + 40, 300, 318, M["iron"])
    rd.cyl(((DX0 + DX1) / 2, DY0 + 165), 175, 22, 118, M["blackplastic"], segs=32)  # robot
    rd.cyl(((DX0 + DX1) / 2, DY0 + 140), 42, 118, 140, M["iron"], segs=20)           # LiDAR turret
    rd.box((DX0 + DX1) / 2 - 60, (DX0 + DX1) / 2 + 60, DY0 - 12, DY0 + 5, 50, 90, M["blackglass"])  # front sensor
    rd.finish()

    # twin socket on the wall behind the fridge (in the air gap): fridge plugged in on the right, robot dock on the left
    bs = Piece("deco_fridge_socket", C)
    BX, BZ, W = 2060, 330, 6850
    bs.box(BX, BX + 146, W - 10, W, BZ, BZ + 86, M["ceramic"], bevel=2)
    for g in (0, 73):
        x0 = BX + g
        bs.box(x0 + 8, x0 + 44, W - 13, W - 10, BZ + 18, BZ + 68, M["ceramic"], bevel=1)
        bs.box(x0 + 50, x0 + 66, W - 15, W - 10, BZ + 30, BZ + 56, M["ceramic"], bevel=1)
        bs.box(x0 + 55, x0 + 61, W - 16, W - 15, BZ + 50, BZ + 54, M["red"])
        bs.box(x0 + 6, x0 + 46, W - 42, W - 13, BZ + 14, BZ + 72, M["pot"] if g else M["blackplastic"], bevel=5)  # plugs
    bs.cyl((BX + 99, BZ + 14), 4, FY1, W - 42, M["pot"], axis="y", segs=8)              # fridge cord into its back
    bs.cyl((BX + 26, W - 28), 4, 6, BZ + 14, M["blackplastic"], segs=8)                # dock cord down to the floor
    bs.cyl((W - 28, 6), 4, DX1 - 40, BX + 26, M["blackplastic"], axis="x", segs=8)     # along the skirting into the dock
    bs.finish()

    # ---- joinery on the bathroom wall (y 3000, x 2000..3580), facing south.
    # One open light-oak niche across the whole wall, drawers below, cabinets above.
    j = Piece("obs_bath_joinery", C)
    NX0, NX1 = 2000, 3580
    MID = (NX0 + NX1) / 2
    j.box(NX0, NX1, 3000, 3550, 0, 100, M["plinth"])
    # four columns lined up with the four upper doors: a pull-out drawer on top, a hinged cupboard below
    W4 = (NX1 - NX0) / 4
    DZ = 670   # drawer / cupboard split
    # cupboards below: two wide open bays (no dividers), one long shelf each; the centre panel carries the
    # hinges of the two middle doors, so each bay is closed by a pair of doors meeting in the middle
    carcass(j, M, NX0, NX1, 3000, 3580, 100, DZ, "+y", shelves=0)
    j.box(MID - 9, MID + 9, 3018, 3580, 118, DZ - 18, M["interior"], uv=0.5)
    for (sa, sb) in ((NX0 + 18, MID - 9), (MID + 9, NX1 - 18)):
        j.box(sa, sb, 3018, 3550, 376, 394, M["interior"], uv=0.5)
    for k in range(4):
        xa, xb = NX0 + k * W4, NX0 + (k + 1) * W4
        carcass(j, M, xa, xb, 3000, 3580, DZ, 870, "+y", shelves=0, bottom=False)      # drawer boxes on top
        ex = (lambda q, a=xa, b=xb: cutlery_insert(q, M, a + 45, b - 45, 3170, 3560, DZ + 2.5 + 32)) if k == 0 else None
        fronts_south(C, M, "k_niche", xa, xb, 3580, 3600, DZ, 870, "drawer", extra=ex)
        fronts_south(C, M, "k_niche_low", xa, xb, 3580, 3600, 100, DZ, "door", hinge="left" if k % 2 == 0 else "right")
    j.box(NX0, NX1, 3000, 3620, 870, 900, M["counter"], bevel=1.5, uv=1.2)
    # white finished end panels on the exposed west end (beside the toilet door)
    j.box(NX0 - 18, NX0, 3000, 3600, 0, 870, M["front_base"], bevel=1.5, uv=0.9)
    j.box(NX0 - 18, NX0, 3000, 3600, 1950, 2600, M["front"], bevel=1.5, uv=0.9)
    # niche lining: back, east side, top, floating shelf.
    # The west end is left open so the niche opens towards the sink run.
    j.box(NX0, NX1, 3000, 3015, 900, 1950, M["interior"], uv=0.5)
    j.box(NX1 - 18, NX1, 3000, 3600, 900, 1950, M["interior"], uv=0.5)
    j.box(NX0, NX1, 3000, 3600, 1932, 1950, M["interior"], uv=0.5)
    j.box(NX0, NX1 - 18, 3015, 3300, 1390, 1420, M["interior"], uv=0.5)
    j.box(NX0 + 20, NX1 - 40, 3520, 3540, 1926, 1932, M["led"])
    j.box(NX0 + 20, NX1 - 40, 3260, 3280, 1384, 1390, M["led"])
    # four upper doors over the niche
    W4 = (NX1 - NX0) / 4
    for k in range(4):
        xa = NX0 + k * W4
        carcass(j, M, xa, xa + W4, 3000, 3580, 1950, 2600, "+y", shelves=1)
        fronts_south(C, M, "k_niche", xa, xa + W4, 3580, 3600, 1950, 2598, "door",
                     hinge="left" if k % 2 == 0 else "right")
    j.finish()

    # plant on the shelf, storage jars on the counter
    d = Piece("deco_niche_props", C)
    d.cyl((2600, 3160), 85, 1420, 1560, M["pot"], r2=95)
    for (dx, dy, dz, r) in ((0, 0, 1640, 110), (-80, 40, 1600, 80), (90, 30, 1590, 75), (20, 90, 1550, 70)):
        d.cyl((2600 + dx, 3160 + dy), r, dz - r * 0.6, dz + r * 0.6, M["leaf"], r2=r * 0.4, segs=7, smooth=False)
    # small standing poster on the shelf, beside the plant and above the kettle
    PX0, PX1, PZ0, PZ1 = 2925, 3145, 1420, 1730
    d.box(PX0, PX1, 3062, 3080, PZ0, PZ1, M["blackmetal"], bevel=2)                 # thin black frame
    d.box(PX0 + 14, PX1 - 14, 3080, 3082, PZ0 + 14, PZ1 - 14, M["canvas"])          # cream print
    d.cyl((3035, 1610), 52, 3082, 3084, M["flower"], axis="y", segs=32)             # orange sun
    d.box(PX0 + 40, PX1 - 40, 3082, 3084, 1500, 1508, M["leaf"])                    # sage horizon line
    d.box(PX0 + 70, PX1 - 70, 3082, 3084, 1470, 1475, M["leaf"])
    d.box(3020, 3050, 3020, 3062, PZ0, PZ0 + 160, M["blackmetal"])                  # stand leg behind
    d.finish()

    # countertop appliances in the open niche (from the current-kitchen photo) + a double socket
    ap = Piece("deco_appliances", C)
    # air fryer, flask, kettle and jug spaced evenly along the niche counter
    FX = -315   # air fryer shift from its original spot
    ap.rbox(2510 + FX, 2810 + FX, 3060, 3380, 900, 1215, M["blackplastic"], 55, segs=6)
    ap.box(2550 + FX, 2770 + FX, 3380, 3384, 950, 1120, M["blackglass"])
    ap.box(2645 + FX, 2675 + FX, 3384, 3420, 960, 1110, M["beige"], bevel=8)        # beige pull handle
    for x in (2610 + FX, 2710 + FX):
        ap.box(x - 18, x + 18, 3360, 3392, 1170, 1200, M["blackplastic"], bevel=8)  # two dials
    ap.box(2560 + FX, 2760 + FX, 3200, 3360, 1215, 1218, M["blackglass"])
    ap.cyl((2600 + FX, 3290), 12, 1218, 1224, M["brass"], segs=12); ap.cyl((2720 + FX, 3290), 12, 1218, 1224, M["brass"], segs=12)
    ap.cyl((2715, 3160), 55, 900, 1160, M["blackplastic"], segs=24)            # black flask
    ap.cyl((2715, 3160), 40, 1160, 1185, M["iron"], segs=20)
    ap.cyl((3030, 3200), 95, 900, 918, M["blackplastic"], segs=28)            # kettle base + body
    ap.cyl((3030, 3200), 80, 918, 1170, M["blackplastic"], r2=70, segs=28)
    ap.cyl((3030, 3200), 30, 1170, 1185, M["iron"], segs=16)
    ap.box(3105, 3125, 3185, 3215, 960, 1140, M["blackplastic"], bevel=4)
    ap.cyl((3340, 3230), 48, 900, 1140, M["clear"], segs=24)                  # clear water jug
    ap.cyl((3340, 3230), 40, 1140, 1170, M["pot"], segs=20)
    # 3-socket power point on wall 1D (niche back panel), at the right-hand end
    for k in range(3):
        x0 = 3285 + k * 88
        Z0 = 1290   # top of the plates sits just under the floating shelf
        ap.box(x0, x0 + 86, 3015, 3025, Z0, Z0 + 86, M["ceramic"], bevel=2)                  # plate
        ap.box(x0 + 12, x0 + 50, 3025, 3029, Z0 + 18, Z0 + 68, M["ceramic"], bevel=1)       # socket face
        for (dx, dz, w2, h2) in ((22, 52, 6, 10), (16, 26, 10, 6), (34, 26, 10, 6)):        # 3 pin slots
            ap.box(x0 + dx, x0 + dx + w2, 3029, 3030, Z0 + dz, Z0 + dz + h2, M["iron"])
        ap.box(x0 + 58, x0 + 76, 3025, 3030, Z0 + 30, Z0 + 56, M["ceramic"], bevel=1)       # rocker switch
        ap.box(x0 + 64, x0 + 70, 3030, 3031, Z0 + 50, Z0 + 54, M["red"])                    # on indicator
    # air fryer plugged into the left socket, kettle base into the middle one; cords run along the back of the counter
    for (x0, xs, ys, yc) in ((3285, 2400, 3060, 3036), (3373, 3125, 3200, 3047)):
        px = x0 + 31
        ap.box(x0 + 10, x0 + 52, 3029, 3058, Z0 + 14, Z0 + 72, M["blackplastic"], bevel=5)  # plug
        ap.cyl((px, yc), 4, 905, Z0 + 14, M["blackplastic"], segs=8)                      # cord down the back panel
        ap.cyl((yc, 905), 4, min(xs, px), max(xs, px), M["blackplastic"], axis="x", segs=8)  # along the counter
        ap.cyl((xs, 905), 4, yc, ys, M["blackplastic"], axis="y", segs=8)                 # into the appliance
    ap.finish()

    # light switches on the east wall (1E), shoulder height, just inside the doorway
    sw = Piece("deco_light_switches", C)
    sw.box(3568, 3580, 6430, 6576, 1300, 1386, M["ceramic"], bevel=2)
    for k in range(3):
        y = 6448 + k * 38
        sw.box(3562, 3568, y, y + 32, 1318, 1368, M["ceramic"], bevel=1)
    sw.finish()

    # ================================================================ V2: hot & cold water dispenser
    # Named x_* so they sort after every V1 part: existing part codes stay the same, the new parts get new codes.
    # Countertop instant hot / cold dispenser on the worktop just north of the steamer, facing the room (+x).
    wd = Piece("x_water_dispenser", C)
    DX0, DX1, DY0, DY1, DZ0, DZ1 = 245, 645, 6080, 6360, 900, 1380
    wd.rbox(DX0, DX1, DY0, DY1, DZ0, DZ1, M["pot"], 30, segs=5)                        # white body
    wd.rbox(DX0 + 2, DX1 - 2, DY0 + 2, DY1 - 2, DZ1, DZ1 + 6, M["steel"], 28, segs=5)  # brushed top cap
    wd.box(DX1 - 1, DX1 + 1, DY0 + 45, DY1 - 45, 950, 1190, M["blackglass"])         # dark dispensing bay
    wd.box(DX1 - 70, DX1 + 1, DY0 + 45, DY1 - 45, 1180, 1192, M["iron"])             # bay ceiling
    wd.box(DX1, DX1 + 60, (DY0 + DY1) / 2 - 13, (DY0 + DY1) / 2 + 13, 1158, 1182, M["steel"], bevel=4)   # spout over the tray
    wd.box(DX1 - 110, DX1 + 85, DY0 + 45, DY1 - 45, 900, 925, M["steel"], bevel=3)   # drip tray in front of the unit
    for k in range(6):                                                                 # tray grille
        y = DY0 + 70 + k * 28
        wd.box(DX1 - 100, DX1 + 78, y, y + 6, 925, 927, M["iron"])
    wd.cyl((DX1 + 42, (DY0 + DY1) / 2), 34, 927, 1045, M["clear"], r2=31, segs=20)   # a glass under the spout
    wd.box(DX1, DX1 + 3, DY0 + 45, DY1 - 45, 1225, 1335, M["blackglass"], bevel=1)   # touch panel
    wd.box(DX1 + 3, DX1 + 4, (DY0 + DY1) / 2 - 30, (DY0 + DY1) / 2 + 30, 1290, 1318, M["display"])   # temperature display
    for (yb, col) in ((DY0 + 80, "red"), ((DY0 + DY1) / 2, "pot"), (DY1 - 80, "blue")):                 # hot / ambient / cold
        wd.cyl((yb, 1252), 16, DX1 + 3, DX1 + 7, M[col], axis="x", segs=20)
    # power: plugged into the free middle socket above the steamer; cord drops behind the steamer to the unit
    SY, SZ = 6580 + 88, 1420
    wd.box(216, 246, SY + 6, SY + 46, SZ + 14, SZ + 72, M["pot"], bevel=5)
    wd.cyl((231, SY + 26), 4, 905, SZ + 14, M["pot"], segs=8)
    wd.cyl((231, 905), 4, DY1 - 30, SY + 26, M["pot"], axis="y", segs=8)
    wd.finish()

    # water line (hidden): tee + angle valve off the cold supply under the sink, PE tube along the back of the base
    # cabinets behind the drawers, up through a grommet in the worktop behind the dispenser.
    wp = Piece("x_water_pipe", C)
    VY = 3250
    wp.cyl((VY, 450), 10, 218, 268, M["chrome"], axis="x")                     # stub out of the wall
    wp.box(258, 282, VY - 16, VY + 16, 432, 468, M["chrome"], bevel=3)         # angle valve
    wp.box(262, 278, VY - 7, VY + 7, 468, 490, M["chrome"])                    # handle
    wp.cyl((270, VY), 5, 140, 432, M["pvcwhite"], segs=10)                     # down to the cabinet floor
    wp.cyl((VY, 140), 5, 235, 270, M["pvcwhite"], axis="x", segs=10)
    wp.cyl((235, 140), 5, VY, 6300, M["pvcwhite"], axis="y", segs=10)          # along the back, through the cabinet sides
    wp.cyl((235, 6300), 5, 140, 960, M["pvcwhite"], segs=10)                   # up through the worktop behind the unit
    wp.cyl((6300, 960), 5, 235, DX0 + 10, M["pvcwhite"], axis="x", segs=10)    # into the back of the dispenser
    wp.finish()

    # 30 x 120 cm surface-mounted panels (user's photo, 2026-12-03), both turned across the kitchen
    ceiling_light(C, M, "ceil_light_k1", 1500, 3500, w=1200, d=300, surface=True)   # nearer the window
    ceiling_light(C, M, "ceil_light_k2", 1800, 5500, w=1200, d=300, surface=True)


# ---------------------------------------------------------------- dining
def build_chair(col, M, name, x, y, rot):
    p = Piece(name, col, local=True)
    for (lx, ly) in ((-195, -185), (195, -185), (-185, 195), (185, 195)):
        p.cyl((lx, ly), 15, 0, 445, M["blackmetal"], r2=10, segs=12)
    p.box(-235, 235, -230, 225, 440, 470, M["leather_taupe"], bevel=12)
    p.box(-215, 215, -235, 200, 470, 505, M["leather_black"], bevel=14)
    # wrap-around back shell: taupe outside, black lining inside; high at the centre
    p.arc(0, -10, 228, 250, 12, 168, 455, lambda a: 650 + 200 * math.sin(math.radians(a)), M["leather_taupe"])
    p.arc(0, -10, 210, 228, 18, 162, 500, lambda a: 640 + 185 * math.sin(math.radians(a)), M["leather_black"])
    p.finish(loc=(x, y), rot=rot)


def build_dining(M):
    C = clear_coll("dining")
    # ---- table, long axis east-west, centre (1550, 8600)
    t = Piece("obs_table", C, local=True)
    t.rbox(-800, 800, -450, 450, 735, 760, M["tabletop"], 70, uv=1.0)
    t.box(-800, 800, -165, 165, 760, 762, M["runner"], uv=0.8)
    t.box(-520, 520, -170, 170, 705, 735, M["blackmetal"], bevel=3)
    for s in (-1, 1):
        b, tp = 45 * s, 450 * s
        t.prism_xz([(b - 14 * s, 30), (b + 14 * s, 30), (tp + 14 * s, 705), (tp - 14 * s, 705)][:: s], -150, 150, M["blackmetal"])
    t.box(-360, 360, -200, 200, 10, 30, M["blackmetal"], bevel=4)
    for (fx, fy) in ((-330, -170), (330, -170), (-330, 170), (330, 170)):
        t.cyl((fx, fy), 14, 0, 10, M["blackmetal"], segs=10)
    t.finish(loc=(1550, 8600))

    build_chair(C, M, "obs_chair_1", 1150, 9180, 2)
    build_chair(C, M, "obs_chair_2", 1950, 9200, -4)
    build_chair(C, M, "obs_chair_3", 1150, 8020, 183)
    build_chair(C, M, "obs_chair_4", 1950, 8000, 176)

    # ---- vase with orange flowers on the runner
    v = Piece("deco_vase", C, local=True)
    v.cyl((0, 0), 60, 762, 790, M["pot"], r2=75)
    v.cyl((0, 0), 75, 790, 850, M["pot"], r2=55)
    for i, (dx, dy, h) in enumerate(((0, 0, 240), (30, 15, 200), (-30, 10, 215), (15, -30, 190), (-20, -25, 225))):
        v.cyl((dx, dy), 3, 850, 850 + h - 60, M["leaf"], segs=6)
        v.cyl((dx, dy), 14, 850 + h - 70, 850 + h, M["flower"], r2=3, segs=8)
    for a in range(0, 360, 60):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        v.box(ca * 60 - 12, ca * 60 + 12, sa * 60 - 12, sa * 60 + 12, 850, 900, M["leaf"])
    v.finish(loc=(1550, 8600))

    # (the cube shelf on the south wall was removed at the owner's request)

    # ---- the painting on the west wall
    pnt = Piece("deco_painting", C)
    yc, w, z0, z1 = 8650, 870, 1070, 2270
    pnt.box(200, 223, yc - w / 2, yc + w / 2, z0, z1, M["canvas"])
    pnt.quad([(224, yc + w / 2, z0), (224, yc - w / 2, z0), (224, yc - w / 2, z1), (224, yc + w / 2, z1)],
             M["painting"], [(0, 0), (1, 0), (1, 1), (0, 1)])
    pnt.finish()

    # ---- wall clock above the hatch (north wall, facing south)
    c = Piece("deco_clock", C)
    c.cyl((1200, 2150), 170, 6950, 6995, M["clockrim"], axis="y", segs=40)
    c.cyl((1200, 2150), 145, 6995, 7000, M["clockface"], axis="y", segs=40)
    c.box(1195, 1205, 7000, 7004, 2150, 2250, M["blackmetal"])
    c.box(1200, 1270, 7004, 7008, 2140, 2150, M["blackmetal"])
    c.finish()

    # ---- wall fan, top-right corner of the balcony wall (seen from the dining room), blowing north
    FXC = 420
    fan = Piece("deco_fan", C)
    fan.box(FXC - 60, FXC + 60, 10100, 10130, 2080, 2260, M["blackmetal"], bevel=4)
    fan.cyl((FXC, 2200), 60, 10100, 9950, M["blackmetal"], axis="y")
    for a in (90, 210, 330):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        fan.box(FXC + ca * 110 - 45, FXC + ca * 110 + 45, 9905, 9915, 2200 + sa * 110 - 45, 2200 + sa * 110 + 45, M["blackmetal"])
    fan.cyl((FXC, 2200), 230, 9960, 9850, M["fanguard"], axis="y", segs=32)
    fan.finish()

    ceiling_light(C, M, "ceil_light_d1", 1550, 8600, w=1200, d=600)


# ---------------------------------------------------------------- common toilet (bath1)
def build_bath(M):
    C = clear_coll("bath")
    _count.clear()
    X0, X1, Y0, Y1 = 2100, 3555, 400, 2900
    T = 8
    # tiled walls (west wall has the door from the kitchen recess, north wall the louvre window)
    w = Piece("deco_bath_tiles", C)
    w.box(X0, X0 + T, Y0, 2150, 0, 2600, M["walltile"], uv=1.2)
    w.box(X0, X0 + T, 2850, Y1, 0, 2600, M["walltile"], uv=1.2)
    w.box(X0, X0 + T, 2150, 2850, 2100, 2600, M["walltile"], uv=1.2)
    w.box(X1 - T, X1, Y0, Y1, 0, 2600, M["walltile"], uv=1.2)
    w.box(X0, X1, Y1 - T, Y1, 0, 2600, M["walltile"], uv=1.2)
    w.box(X0, 2350, Y0, Y0 + T, 0, 2600, M["walltile"], uv=1.2)
    w.box(3250, X1, Y0, Y0 + T, 0, 2600, M["walltile"], uv=1.2)
    w.box(2350, 3250, Y0, Y0 + T, 0, 1500, M["walltile"], uv=1.2)
    w.box(2350, 3250, Y0, Y0 + T, 2100, 2600, M["walltile"], uv=1.2)
    # tiled pipe ledge along the east wall, white trim on top
    w.box(3435, X1 - T, 1250, 2600, 0, 1000, M["walltile"], uv=1.2)
    w.box(3425, X1 - T, 1250, 2600, 1000, 1015, M["ceramic"])
    # stainless rack in the shower corner, under the window
    w.box(2700, 3100, Y0 + T + 20, Y0 + T + 130, 1200, 1205, M["chrome"])
    w.box(2700, 3100, Y0 + T + 125, Y0 + T + 130, 1200, 1260, M["chrome"])
    for xx in (2700, 3100):
        w.box(xx - 3, xx + 3, Y0 + T, Y0 + T + 130, 1200, 1270, M["chrome"])
    # floor drain
    w.box(3050, 3200, 1500, 1650, 0, 4, M["steel"])
    w.finish()

    # shower set on the east wall: mixer, rail, head, hose
    sh = Piece("deco_shower", C)
    sh.cyl((900, 1000), 28, X1 - T - 90, X1 - T, M["chrome"], axis="x")
    sh.cyl((X1 - T - 70, 1000), 22, 780, 1020, M["chrome"], axis="y")
    sh.box(X1 - T - 110, X1 - T - 60, 860, 880, 1030, 1050, M["chrome"])
    sh.cyl((X1 - T - 25, 900), 12, 1000, 2050, M["chrome"])
    sh.box(X1 - T - 40, X1 - T, 880, 920, 1600, 1650, M["chrome"])
    sh.cyl((X1 - T - 150, 900), 60, 2020, 2050, M["chrome"], segs=24)
    sh.cyl((900, 2060), 10, X1 - T - 150, X1 - T - 20, M["chrome"], axis="x")
    sh.cyl((X1 - T - 60, 880), 7, 600, 1000, M["chrome"], segs=8)
    sh.finish()

    # wall-hung vanity (dark wood) with ceramic basin + mirror cabinet above
    VY0, VY1 = 1250, 1850
    v = Piece("obs_vanity", C)
    carcass(v, M, 2995, 3435, VY0, VY1, 450, 880, "+x", mat=M["vanity"], shelves=0)
    v.box(2955, 3435, VY0 - 10, VY1 + 10, 880, 960, M["ceramic"], bevel=8)
    v.box(3010, 3330, VY0 + 60, VY1 - 60, 958, 961, M["chrome"])   # drain ring area
    v.box(3020, 3320, VY0 + 70, VY1 - 70, 961, 962, M["ceramic"])
    v.cyl((3390, 1550), 22, 960, 1100, M["chrome"])
    v.cyl((1550, 1095), 13, 3260, 3390, M["chrome"], axis="x")
    v.box(3370, 3410, 1540, 1560, 1100, 1130, M["chrome"])
    v.cyl((3200, 450), 20, 0, 450, M["steel"])                       # trap pipe
    v.finish()
    front(C, M, "b_vanity", 2975, 2995, VY0 + 2, (VY0 + VY1) / 2 - 2, 455, 820, "door", (-1, 0),
          hinge=(2975, VY0 + 2), mat="vanity")
    front(C, M, "b_vanity", 2975, 2995, (VY0 + VY1) / 2 + 2, VY1 - 2, 455, 820, "door", (-1, 0),
          hinge=(2975, VY1 - 2), mat="vanity")
    mc = Piece("deco_mirror_cabinet", C)
    carcass(mc, M, 3415, X1 - T, VY0 + 20, VY1 - 20, 1350, 2150, "+x", mat=M["vanity"], shelves=2)
    mc.finish()
    front(C, M, "b_mirror", 3395, 3415, VY0 + 22, VY1 - 22, 1352, 2148, "door", (-1, 0),
          hinge=(3395, VY0 + 22), mat="mirror")

    # one-piece toilet against the ledge, bidet spray beside it
    t = Piece("obs_toilet", C)
    t.rbox(3255, 3435, 2060, 2440, 380, 800, M["ceramic"], 40, segs=4)
    t.rbox(3240, 3445, 2050, 2450, 795, 815, M["ceramic"], 30, segs=4)
    t.rbox(2780, 3300, 2085, 2415, 0, 390, M["ceramic"], 150, segs=8)
    t.rbox(2750, 3290, 2075, 2425, 390, 420, M["ceramic"], 165, segs=8)
    t.box(3300, 3340, 2120, 2140, 700, 740, M["chrome"])
    t.finish()
    b = Piece("deco_bidet_spray", C)
    b.box(X1 - T - 30, X1 - T, 2735, 2765, 480, 540, M["chrome"])
    b.cyl((X1 - T - 40, 2750), 12, 520, 640, M["steel"])
    b.cyl((X1 - T - 40, 2750), 7, 120, 520, M["steel"], segs=8)
    b.box(3425, X1 - T, 2600, 2900, 250, 270, M["steel"])            # water pipe along the wall
    b.finish()

    # (the tri-fold toilet door is generated by the web viewer, see js/main.js)

    # south wall (photo 3): soil stack + steel pipes in the corner, water heater, towel rack, roll holder
    SW = Y1 - T
    sp = Piece("deco_soil_stack", C)
    sp.cyl((3460, 2805), 75, 0, 2600, M["pvcwhite"], segs=28)
    for z in (850, 1520, 2050):
        sp.cyl((3460, 2805), 82, z, z + 70, M["pvcwhite"], segs=28)
    sp.cyl((2805, 2200), 40, 3380, 3460, M["pvcwhite"], axis="x", segs=16)
    sp.cyl((3350, 2870), 10, 0, 2430, M["steel"], segs=10)
    sp.cyl((3315, 2875), 10, 0, 2050, M["steel"], segs=10)
    sp.cyl((2430, 2875), 9, 3350, 2100, M["steel"], axis="x", segs=10)
    sp.finish()
    wh = Piece("deco_water_heater", C)
    wh.rbox(2830, 3230, SW - 300, SW, 2050, 2520, M["pvcwhite"], 90, segs=6)
    wh.cyl((3030, 2330), 55, SW - 300, SW - 318, M["ceramic"], axis="y", segs=28)
    wh.cyl((3030, 2330), 30, SW - 318, SW - 330, M["pvcwhite"], axis="y", segs=20)
    wh.box(2920, 2960, SW - 300, SW - 298, 2440, 2460, M["display"])
    for (x, col) in ((2930, "red"), (3130, "blue")):
        wh.cyl((x, SW - 150), 10, 1940, 2050, M["steel"], segs=10)
        wh.box(x - 18, x + 18, SW - 170, SW - 130, 1990, 2010, M[col])
    wh.cyl((1940, SW - 150), 9, 2930, 3315, M["steel"], axis="x", segs=10)
    wh.finish()
    tr = Piece("deco_towel_rack", C)
    for (z, dy) in ((1660, 150), (1540, 110)):
        tr.cyl((SW - dy, z), 11, 2790, 3330, M["chrome"], axis="x", segs=14)
    tr.box(2790, 3330, SW - 170, SW - 130, 1664, 1670, M["chrome"])
    for x in (2810, 3310):
        tr.box(x - 12, x + 12, SW - 170, SW, 1520, 1680, M["chrome"], bevel=3)
    tr.finish()
    rh = Piece("deco_roll_holder", C)
    rh.box(2940, 3090, SW - 90, SW, 640, 720, M["steel"], bevel=4)
    rh.finish()
    ceiling_light(C, M, "ceil_light_b1", 2800, 1700)


# ---------------------------------------------------------------- export
def export(colname):
    vl = SC.view_layers[0]
    objs = list(coll(colname).objects)
    for o in SC.objects:
        o.select_set(False, view_layer=vl)
    for o in objs:
        o.select_set(True, view_layer=vl)
    vl.objects.active = objs[0]
    with bpy.context.temp_override(scene=SC, view_layer=vl, active_object=objs[0],
                                   selected_objects=objs):
        bpy.ops.export_scene.gltf(filepath=MODELS + "/" + colname + ".glb", export_format="GLB",
                                  use_selection=True, use_active_scene=True, export_apply=True,
                                  export_yup=True, export_image_format="AUTO",
                                  export_lights=False, export_cameras=False,
                                  export_extras=True)


def run(which=("kitchen", "dining", "bath"), do_export=True):
    global _M
    M = build_materials()
    _M = M
    if "kitchen" in which:
        build_kitchen(M)
    if "dining" in which:
        build_dining(M)
    if "bath" in which:
        build_bath(M)
    if do_export:
        for w in which:
            export(w)
    return M
