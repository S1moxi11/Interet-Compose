"""Logements et hôtels en miniature, et les lauriers du guide."""

import math

import bpy
from studio import ball, box, cylinder, loft, matter, prism, shoot

# La caméra regarde depuis -x et -y : ce sont ces deux façades qui se voient.
FACES = {"left": (-1, 0), "front": (0, -1)}


def plate(width, depth):
    """Socle de la maquette."""
    box("shade", (0, 0, -0.12), (width, depth, 0.24), 0.1)


def tree(x, y, size=1.0, matter_name="shade"):
    cylinder("anthracite", (x, y, 0.3 * size), 0.07 * size, 0.6 * size, bevel=0)
    ball(matter_name, (x, y, 0.95 * size), 0.46 * size, (1, 1, 1.12))


def fir(x, y, size=1.0, matter_name="shade"):
    cylinder("anthracite", (x, y, 0.15 * size), 0.07 * size, 0.3 * size, bevel=0)
    for index in range(3):
        cylinder(matter_name, (x, y, (0.5 + index * 0.38) * size), (0.48 - index * 0.12) * size, 0.55 * size, top=0.02, bevel=0.01, sides=28)


def panel(matter_name, block, face, across, height, size, depth=0.05, bevel=0.012):
    """Rectangle posé sur une façade : fenêtre, porte, enseigne. `across` va de gauche à droite."""
    (x, y, _), (width, length, _) = block
    side_x, side_y = FACES[face]
    if side_x:
        return box(matter_name, (x - width / 2, y - across, height), (depth, size[0], size[1]), bevel)
    return box(matter_name, (x + across, y - length / 2, height), (size[0], depth, size[1]), bevel)


def windows(block, face, columns, rows, size, start, step, lit=(), sill=True):
    """Rangées de fenêtres ; `lit` cite les couples (colonne, étage) allumés."""
    (_, _, _), (width, length, _) = block
    span = length if face == "left" else width
    gap = span / columns
    for row in range(rows):
        for column in range(columns):
            across = -span / 2 + gap * (column + 0.5)
            height = start + row * step
            matter_name = "window" if (column, row) in lit else "glass"
            panel(matter_name, block, face, across, height, size)
            if sill:
                panel("light", block, face, across, height - size[1] / 2 - 0.03, (size[0] + 0.08, 0.045), 0.12, 0.01)


def wall(matter_name, center, size, bevel=0.03):
    """Bloc de bâtiment, sous la forme attendue par `panel` et `windows`."""
    x, y, base = center
    box(matter_name, (x, y, base + size[2] / 2), size, bevel)
    return (center, size)


def gable_roof(center, width, depth, height, matter_name="shade", overhang=0.18, thickness=0.12, axis="y"):
    """Toit à deux pans, faîtage le long de `axis`, avec les pignons fermés."""
    half = width / 2
    slope = math.hypot(half, height)
    lift = thickness * slope / half
    edge = overhang * height / half
    outline = [
        (-half - overhang, -edge),
        (0, height),
        (half + overhang, -edge),
        (half + overhang, -edge + lift),
        (0, height + lift),
        (-half - overhang, -edge + lift),
    ]
    prism(matter_name, outline, center, depth + overhang * 2, 0.02, axis)


def gable(matter_name, center, width, depth, height, axis="y"):
    prism(matter_name, [(-width / 2, 0), (width / 2, 0), (0, height)], center, depth, 0, axis)


def fence(points):
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        length = math.hypot(x1 - x0, y1 - y0)
        count = max(2, round(length / 0.28))
        angle = math.degrees(math.atan2(y1 - y0, x1 - x0))
        box("light", ((x0 + x1) / 2, (y0 + y1) / 2, 0.26), (length, 0.03, 0.04), 0.008, angle)
        for index in range(count + 1):
            t = index / count
            box("light", (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.2), (0.06, 0.04, 0.4), 0.012, angle)


def path_stones(points):
    for x, y in points:
        box("stone", (x, y, 0.02), (0.34, 0.34, 0.05), 0.02, rotation=(x * 40 + y * 25) % 20 - 10)


# ---------------------------------------------------------------------------- Pièces vues de haut


def room(width, depth):
    """Pièce ouverte : le sol et les deux murs du fond."""
    height = 2.3
    box("anthracite", (0, 0, -0.1), (width + 0.3, depth + 0.3, 0.2), 0.05)
    box("light", (0, 0, 0.02), (width, depth, 0.06), 0.01)
    box("stone", (width / 2 + 0.07, 0.07, height / 2), (0.14, depth + 0.28, height), 0.02)
    box("stone", (0, depth / 2 + 0.07, height / 2), (width, 0.14, height), 0.02)


def bed(x, y, width=1.0, length=2.0, blanket="emerald"):
    box("shade", (x, y, 0.2), (width + 0.1, length + 0.1, 0.22), 0.04)
    box("light", (x, y, 0.4), (width, length, 0.24), 0.08)
    box(blanket, (x, y - length * 0.16, 0.44), (width + 0.06, length * 0.68, 0.24), 0.09)
    box("light", (x, y + length * 0.36, 0.58), (width * 0.72, 0.4, 0.16), 0.075)


def desk(x, y, width):
    box("shade", (x, y, 0.76), (width, 0.6, 0.06), 0.02)
    for side_x in (-1, 1):
        for side_y in (-1, 1):
            box("anthracite", (x + side_x * (width / 2 - 0.05), y + side_y * 0.25, 0.37), (0.05, 0.05, 0.74), 0.01)


def laptop(x, y, z):
    box("stone", (x, y, z + 0.015), (0.4, 0.28, 0.025), 0.008)
    box("window", (x, y + 0.15, z + 0.15), (0.4, 0.02, 0.27), 0.01)


def night_window(width, depth, across, on_back=True, size=(0.95, 0.95), height=1.5):
    """Fenêtre d'une pièce, percée dans le mur du fond ou dans celui de droite."""
    if on_back:
        box("light", (across, depth / 2 - 0.01, height), (size[0] + 0.12, 0.05, size[1] + 0.12), 0.015)
        box("glass", (across, depth / 2 - 0.035, height), (size[0], 0.04, size[1]), 0.01)
        box("light", (across, depth / 2 - 0.06, height), (0.04, 0.03, size[1]), 0.005)
    else:
        box("light", (width / 2 - 0.01, across, height), (0.05, size[0] + 0.12, size[1] + 0.12), 0.015)
        box("glass", (width / 2 - 0.035, across, height), (0.04, size[0], size[1]), 0.01)
        box("light", (width / 2 - 0.06, across, height), (0.03, 0.04, size[1]), 0.005)


def books(x, y, z):
    """Rangée de livres contre le mur de droite."""
    for index, name in enumerate(("light", "stone", "shade", "emerald", "anthracite", "light", "stone")):
        height = 0.2 + (index * 7 % 5) * 0.02
        box(name, (x, y - index * 0.075, z + height / 2), (0.18, 0.06, height), 0.008)


def plant(x, y, size=1.0):
    cylinder("light", (x, y, 0.14 * size), 0.13 * size, 0.28 * size, top=0.17 * size, bevel=0.015)
    for index in range(7):
        angle = index / 7 * math.tau
        leaf = ball("shade" if index % 2 else "stone", (x + math.cos(angle) * 0.13 * size, y + math.sin(angle) * 0.13 * size, 0.55 * size), 0.2 * size, (0.35, 0.16, 1.4))
        leaf.rotation_euler = (math.sin(angle) * -0.5, math.cos(angle) * 0.5, angle)


def student_room():
    room(2.7, 3.3)
    bed(0.75, 0.55, 0.95, 1.95)
    desk(-0.55, 1.3, 1.3)
    laptop(-0.6, 1.3, 0.79)
    cylinder("anthracite", (-0.05, 1.42, 0.81), 0.09, 0.03)
    cylinder("anthracite", (-0.05, 1.42, 0.98), 0.015, 0.34, bevel=0)
    cylinder("emerald-lamp", (-0.05, 1.38, 1.15), 0.11, 0.12, top=0.05, bevel=0.01)
    box("anthracite", (-0.6, 0.72, 0.44), (0.42, 0.42, 0.06), 0.02)
    box("anthracite", (-0.6, 0.5, 0.72), (0.4, 0.05, 0.45), 0.02)
    cylinder("anthracite", (-0.6, 0.72, 0.21), 0.03, 0.42, bevel=0)
    night_window(2.7, 3.3, -0.55, size=(0.85, 0.7), height=1.75)
    box("shade", (1.24, 0.55, 1.45), (0.22, 1.2, 0.05), 0.01)
    books(1.22, 1.0, 1.48)
    # Affiches punaisées de travers.
    box("light", (1.33, -0.75, 1.5), (0.02, 0.5, 0.7), 0.004)
    box("shade", (1.315, -0.75, 1.55), (0.02, 0.34, 0.34), 0.004)
    for index in range(4):
        box(["shade", "light", "stone", "coral"][index], (-0.95 + index * 0.02, -1.15, 0.08 + index * 0.05), (0.34, 0.26, 0.045), 0.006, index * 9)


def studio():
    room(3.7, 3.7)
    box("stone", (-0.75, -0.75, 0.06), (1.7, 1.5, 0.03), 0.01)
    bed(1.05, 0.75, 1.25, 1.95, "shade")
    # Coin cuisine, contre le mur du fond.
    box("shade", (-0.95, 1.52, 0.44), (1.65, 0.6, 0.86), 0.02)
    box("light", (-0.95, 1.5, 0.89), (1.7, 0.66, 0.05), 0.01)
    for index in range(3):
        box("anthracite", (-1.5 + index * 0.55, 1.21, 0.44), (0.5, 0.03, 0.74), 0.01)
    box("glass", (-0.6, 1.5, 0.92), (0.5, 0.42, 0.02), 0.005)
    box("metal", (-1.35, 1.5, 0.9), (0.42, 0.36, 0.04), 0.02)
    cylinder("emerald", (-0.5, 1.5, 1.0), 0.11, 0.14, bevel=0.015)
    box("light", (0.05, 1.5, 0.88), (0.6, 0.62, 1.72), 0.04)
    box("shade", (0.05, 1.18, 1.18), (0.56, 0.02, 0.015), 0.002)
    box("shade", (-0.95, 1.68, 1.75), (1.65, 0.32, 0.5), 0.02)
    # Une table, deux chaises : pour le jour où quelqu'un viendra.
    cylinder("light", (-0.85, -0.75, 0.72), 0.48, 0.05)
    cylinder("anthracite", (-0.85, -0.75, 0.36), 0.04, 0.7, bevel=0)
    cylinder("anthracite", (-0.85, -0.75, 0.07), 0.24, 0.04)
    for x, y in ((-1.5, -0.75), (-0.85, -1.4)):
        cylinder("shade", (x, y, 0.45), 0.2, 0.06, bevel=0.02)
        cylinder("anthracite", (x, y, 0.22), 0.025, 0.44, bevel=0)
    laptop(-0.85, -0.7, 0.75)
    night_window(3.7, 3.7, 0.75, on_back=False, size=(1.2, 1.0), height=1.55)
    plant(1.45, -1.35, 1.25)
    cylinder("anthracite", (0.2, 0.2, 0.4), 0.02, 0.8, bevel=0)
    cylinder("lamp", (0.2, 0.2, 0.86), 0.13, 0.2, top=0.09, bevel=0.01)


# ------------------------------------------------------------------------------- Maisons, immeubles


def parents():
    plate(6.2, 5.4)
    house = wall("light", (0.35, 0.5, 0), (2.9, 2.6, 1.9))
    gable("light", (0.35, 0.5, 1.9), 2.6, 2.9, 1.15, axis="x")
    gable_roof((0.35, 0.5, 1.9), 2.6, 2.9, 1.15, "shade", axis="x")
    garage = wall("stone", (2.35, 0.15, 0), (1.35, 1.9, 1.15))
    box("shade", (2.35, 0.15, 1.2), (1.5, 2.05, 0.12), 0.02)
    panel("anthracite", garage, "front", 0, 0.45, (1.0, 0.85))
    for index in range(3):
        panel("shade", garage, "front", 0, 0.25 + index * 0.22, (0.96, 0.02), 0.07, 0.004)
    panel("emerald", house, "front", 0.1, 0.5, (0.5, 0.98))
    box("stone", (0.45, -1.02, 0.05), (0.8, 0.5, 0.1), 0.02)
    panel("glass", house, "front", -0.9, 0.72, (0.62, 0.62))
    panel("glass", house, "front", 0.95, 0.72, (0.62, 0.62))
    panel("glass", house, "left", -0.65, 0.72, (0.62, 0.62))
    panel("glass", house, "left", 0.65, 0.72, (0.62, 0.62))
    # Ta chambre d'ado, sous le toit.
    panel("window", house, "left", 0, 1.95, (0.62, 0.6))
    box("stone", (1.1, 1.1, 2.9), (0.32, 0.32, 0.9), 0.02)
    path_stones([(0.4, -1.4), (0.3, -1.85), (0.38, -2.3)])
    tree(-2.1, -1.3, 1.35)
    tree(-2.3, 1.6, 1.0, "stone")
    cylinder("anthracite", (1.2, -2.2, 0.28), 0.03, 0.56, bevel=0)
    box("coral", (1.2, -2.2, 0.62), (0.2, 0.34, 0.18), 0.05)


def flatshare():
    plate(5.0, 4.6)
    block = wall("stone", (0.2, 0.35, 0), (3.1, 2.8, 4.0))
    box("shade", (0.2, 0.35, 4.05), (3.3, 3.0, 0.14), 0.03)
    # Une seule porte palière, mais trois chambres qui veillent.
    windows(block, "front", 4, 3, (0.42, 0.72), 1.5, 1.05, lit={(0, 1), (2, 1), (3, 1)})
    windows(block, "left", 3, 3, (0.42, 0.72), 1.5, 1.05, lit={(1, 1)})
    panel("anthracite", block, "front", 0.05, 0.5, (0.6, 1.0))
    panel("glass", block, "front", -0.95, 0.5, (0.85, 0.66))
    panel("glass", block, "front", 1.0, 0.5, (0.85, 0.66))
    box("emerald", (-0.75, -1.24, 0.98), (1.0, 0.42, 0.06), 0.02)
    box("shade", (0.9, 0.9, 4.4), (0.5, 0.5, 0.6), 0.03)
    cylinder("anthracite", (-0.6, 0.9, 4.35), 0.02, 0.6, bevel=0)
    # Deux vélos contre le mur.
    for x in (1.25, 1.75):
        for shift in (-0.24, 0.24):
            wheel_at = (x + shift, -1.35 - (x - 1.25) * 0.4, 0.23)
            cylinder("black", wheel_at, 0.22, 0.03, axis="y", bevel=0.008)
            cylinder("stone", (wheel_at[0], wheel_at[1] - 0.012, 0.23), 0.17, 0.03, axis="y", bevel=0.004)
        box("light", (x, -1.35 - (x - 1.25) * 0.4, 0.4), (0.46, 0.03, 0.03), 0.01)
    tree(-1.9, -1.5, 1.15)


def apartment():
    plate(5.2, 4.8)
    block = wall("light", (0.2, 0.3, 0), (3.0, 2.7, 5.0))
    wall("anthracite", (0.2, 0.3, 0), (3.06, 2.76, 0.85))
    box("shade", (0.2, 0.3, 5.03), (3.1, 2.8, 0.1), 0.02)
    box("stone", (0.8, 0.8, 5.3), (0.9, 0.9, 0.5), 0.03)
    windows(block, "front", 3, 4, (0.6, 0.62), 1.42, 1.0, lit={(0, 2), (1, 2)}, sill=False)
    windows(block, "left", 2, 4, (0.7, 0.62), 1.42, 1.0, lit={(1, 2)}, sill=False)
    # Balcons filants, garde-corps en verre fumé.
    for floor in range(4):
        height = 1.02 + floor
        box("stone", (-0.3, -1.28, height), (2.0, 0.55, 0.09), 0.02)
        box("glass", (-0.3, -1.53, height + 0.2), (2.0, 0.03, 0.34), 0.008)
        box("glass", (-1.28, -1.28, height + 0.2), (0.03, 0.5, 0.34), 0.008)
        if floor == 2:
            ball("emerald", (0.45, -1.3, height + 0.24), 0.17)
    panel("glass", block, "front", 0.2, 0.42, (0.8, 0.76), 0.1)
    box("stone", (0.4, -1.3, 0.87), (1.1, 0.6, 0.07), 0.02)
    tree(-1.95, -1.55, 1.2)
    tree(2.05, -1.6, 0.95, "stone")


def cottage():
    plate(6.6, 6.0)
    house = wall("light", (0.3, 0.6, 0), (2.9, 2.1, 1.25))
    gable("light", (0.3, 0.6, 1.25), 2.1, 2.9, 1.5, axis="x")
    gable_roof((0.3, 0.6, 1.25), 2.1, 2.9, 1.5, "anthracite", overhang=0.26, axis="x")
    panel("emerald", house, "front", 0.25, 0.46, (0.48, 0.92))
    panel("window", house, "front", -0.75, 0.68, (0.56, 0.52))
    panel("window", house, "front", 1.0, 0.68, (0.56, 0.52))
    panel("glass", house, "left", -0.42, 0.68, (0.5, 0.52))
    panel("glass", house, "left", 0.42, 0.68, (0.5, 0.52))
    panel("window", house, "left", 0, 1.75, (0.42, 0.42))
    box("stone", (1.15, 1.0, 2.55), (0.36, 0.36, 1.1), 0.03)
    # Un filet de fumée au-dessus de la cheminée.
    for index, (dx, size) in enumerate(((0.02, 0.13), (0.14, 0.17), (0.34, 0.2))):
        ball("light", (1.15 + dx, 1.0, 3.35 + index * 0.33), size)
    path_stones([(0.55, -0.75), (0.45, -1.2), (0.6, -1.65), (0.5, -2.1), (0.6, -2.5)])
    fence([(-2.9, -2.65), (0.15, -2.65)])
    fence([(1.0, -2.65), (2.95, -2.65)])
    fir(-2.3, 1.5, 1.75)
    fir(-2.45, 0.1, 1.25, "stone")
    fir(2.6, 1.9, 1.6)
    tree(2.35, -1.3, 1.1)
    for x, y in ((-1.6, -1.6), (-1.15, -1.75), (-1.4, -1.25)):
        ball("coral", (x, y, 0.12), 0.09)
        ball("shade", (x + 0.12, y + 0.1, 0.1), 0.14)


def house():
    plate(6.4, 5.8)
    main = wall("light", (0.7, 0.55, 0), (2.7, 2.9, 2.5))
    gable("light", (0.7, 0.55, 2.5), 2.7, 2.9, 1.0)
    gable_roof((0.7, 0.55, 2.5), 2.7, 2.9, 1.0, "anthracite")
    wing = wall("stone", (-1.25, 0.9, 0), (1.5, 2.0, 1.2))
    box("anthracite", (-1.25, 0.9, 1.25), (1.65, 2.15, 0.12), 0.02)
    panel("window", wing, "left", 0, 0.62, (1.3, 0.72))
    panel("window", wing, "front", 0, 0.62, (0.9, 0.72))
    panel("emerald", main, "front", 0.55, 0.52, (0.52, 1.02))
    panel("window", main, "front", -0.5, 0.72, (0.86, 0.66))
    panel("glass", main, "front", -0.6, 1.85, (0.55, 0.66))
    panel("glass", main, "front", 0.6, 1.85, (0.55, 0.66))
    cylinder("glass", (0.7, -0.9, 2.95), 0.24, 0.06, axis="y")
    panel("glass", main, "left", 0.6, 1.85, (0.55, 0.66))
    panel("glass", main, "left", -0.6, 1.85, (0.55, 0.66))
    box("stone", (1.25, -1.15, 1.12), (0.95, 0.5, 0.06), 0.02)
    box("stone", (1.25, -1.2, 0.05), (0.9, 0.6, 0.1), 0.02)
    path_stones([(1.25, -1.75), (1.3, -2.2), (1.22, -2.6)])
    # Une balançoire et une haie.
    for x in (-2.15, -1.15):
        for side in (-1, 1):
            leg = cylinder("stone", (x, -1.35 + side * 0.17, 0.5), 0.035, 1.05, bevel=0)
            leg.rotation_euler.x = math.radians(side * 18)
    cylinder("stone", (-1.65, -1.35, 0.99), 0.035, 1.1, axis="x", bevel=0)
    for x in (-1.78, -1.52):
        cylinder("light", (x, -1.35, 0.65), 0.01, 0.66, bevel=0)
    box("coral", (-1.65, -1.35, 0.32), (0.36, 0.17, 0.04), 0.012)
    for index in range(7):
        ball("shade", (-2.75 + index * 0.02, 1.9 - index * 0.62, 0.24), 0.33, (0.8, 1, 0.9))
    tree(2.7, -1.7, 1.25)


def penthouse():
    plate(4.6, 4.6)
    tower = wall("anthracite", (0, 0.1, 0), (2.7, 2.7, 6.2))
    windows(tower, "front", 5, 9, (0.4, 0.46), 0.75, 0.6, lit={(3, 2), (1, 5)}, sill=False)
    windows(tower, "left", 5, 9, (0.4, 0.46), 0.75, 0.6, lit={(2, 4), (4, 1)}, sill=False)
    box("stone", (0, 0.1, 6.24), (3.0, 3.0, 0.14), 0.03)
    # Le dernier étage : baies allumées, terrasse, bassin et pins en pot.
    loft_block = wall("light", (0.35, 0.45, 6.3), (1.9, 1.9, 0.95))
    panel("window", loft_block, "front", 0, 6.76, (1.6, 0.66))
    panel("window", loft_block, "left", 0, 6.76, (1.6, 0.66))
    for shift in (-0.27, 0.27):
        panel("anthracite", loft_block, "front", shift, 6.76, (0.04, 0.68), 0.08, 0.005)
        panel("anthracite", loft_block, "left", shift, 6.76, (0.04, 0.68), 0.08, 0.005)
    box("light", (0.3, 0.4, 7.32), (2.3, 2.3, 0.12), 0.03)
    box("emerald-lamp", (-0.6, -0.98, 6.33), (1.15, 0.36, 0.03), 0.01)
    box("light", (-0.6, -0.98, 6.31), (1.3, 0.5, 0.05), 0.02)
    for center, size in (((0, -1.36, 6.5), (2.9, 0.025, 0.36)), ((-1.46, 0.1, 6.5), (0.025, 2.9, 0.36))):
        box("glass", center, size, 0.005)
    for x, y in ((0.95, -1.0), (-1.1, 1.15)):
        cylinder("shade", (x, y, 6.4), 0.11, 0.2)
        ball("emerald", (x, y, 6.68), 0.2)
    panel("window", tower, "front", 0, 0.3, (0.8, 0.5), 0.08)
    box("stone", (0, -1.55, 0.62), (1.2, 0.6, 0.06), 0.02)
    tree(-1.7, -1.6, 0.8)
    tree(1.75, -1.65, 0.7, "stone")


# ------------------------------------------------------------------------------------------ Hôtels


def sign(text, location, size):
    """Lettres lumineuses, face à la rue."""
    curve = bpy.data.curves.new("sign", "FONT")
    curve.body = text
    curve.size = size
    curve.extrude = size * 0.09
    curve.align_x = "CENTER"
    curve.space_character = 1.12
    obj = bpy.data.objects.new("sign", curve)
    obj.location = location
    obj.rotation_euler.x = math.radians(90)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(matter("lamp"))


def parasol(x, y, size):
    cylinder("light", (x, y, 0.42 * size), 0.02 * size, 0.84 * size, bevel=0)
    cylinder("emerald", (x, y, 0.84 * size), 0.42 * size, 0.2 * size, top=0.02, bevel=0.008, sides=8)
    cylinder("light", (x, y, 0.27 * size), 0.2 * size, 0.035 * size, bevel=0.008)
    for side in (-1, 1):
        cylinder("shade", (x + side * 0.32 * size, y, 0.12 * size), 0.09 * size, 0.24 * size, bevel=0.015)


def lantern(x, y):
    cylinder("anthracite", (x, y, 0.4), 0.025, 0.8, bevel=0)
    ball("lamp", (x, y, 0.86), 0.09)


def inn():
    plate(6.8, 5.8)
    main = wall("light", (0.5, 0.7, 0), (3.7, 2.4, 2.1))
    gable("light", (0.5, 0.7, 2.1), 2.4, 3.7, 1.35, axis="x")
    gable_roof((0.5, 0.7, 2.1), 2.4, 3.7, 1.35, "anthracite", overhang=0.22, axis="x")
    windows(main, "front", 5, 1, (0.4, 0.55), 1.55, 1, lit={(0, 0), (3, 0)})
    for across in (-1.4, -0.75, 0.75, 1.4):
        panel("window", main, "front", across, 0.62, (0.42, 0.62))
    windows(main, "left", 2, 2, (0.42, 0.55), 0.62, 0.93, lit={(1, 0)})
    panel("glass", main, "left", 0, 2.55, (0.42, 0.5))
    panel("emerald", main, "front", 0, 0.52, (0.58, 1.02))
    box("stone", (0.5, -0.65, 0.05), (1.0, 0.5, 0.1), 0.02)
    # Trois chiens-assis dans la pente du toit.
    for x in (-0.65, 0.5, 1.65):
        dormer = wall("light", (x, -0.02, 2.3), (0.5, 0.7, 0.5), 0.01)
        gable("light", (x, -0.02, 2.8), 0.5, 0.7, 0.24)
        gable_roof((x, -0.02, 2.8), 0.5, 0.7, 0.24, "anthracite", overhang=0.06, thickness=0.05)
        panel("window" if x == 0.5 else "glass", dormer, "front", 0, 2.58, (0.3, 0.32))
    box("stone", (1.7, 1.2, 3.35), (0.34, 0.34, 0.9), 0.02)
    # L'enseigne, sur sa potence.
    cylinder("anthracite", (-2.35, -1.75, 0.8), 0.04, 1.6, bevel=0)
    box("anthracite", (-2.0, -1.75, 1.52), (0.7, 0.04, 0.04), 0.01)
    box("light", (-1.93, -1.75, 1.22), (0.52, 0.05, 0.42), 0.04)
    box("emerald", (-1.93, -1.78, 1.22), (0.3, 0.03, 0.2), 0.03)
    parasol(1.5, -1.65, 1.05)
    parasol(2.5, -1.5, 1.05)
    lantern(-0.35, -1.15)
    lantern(1.0, -1.15)
    path_stones([(0.35, -1.3), (0.2, -1.75), (0.3, -2.2), (0.2, -2.6)])
    tree(-2.6, 1.3, 1.35)
    fir(-2.35, 0.1, 1.2)


def grand():
    plate(6.6, 5.4)
    main = wall("light", (0.2, 0.45, 0), (4.6, 3.0, 3.5))
    wall("stone", (0.2, 0.45, 0), (4.68, 3.08, 1.05))
    windows(main, "front", 7, 2, (0.36, 0.72), 1.75, 1.08, lit={(1, 0), (4, 1), (5, 0), (2, 1)})
    windows(main, "left", 4, 2, (0.4, 0.72), 1.75, 1.08, lit={(2, 1), (0, 0)})
    box("light", (0.2, 0.45, 3.55), (4.86, 3.26, 0.14), 0.03)
    # Toit à la Mansart et ses lucarnes.
    loft(
        "anthracite",
        [(-2.35, 3.6), (-2.02, 4.5), (2.42, 4.5), (2.75, 3.6)],
        1.52,
        lambda x, t, z: (x, t * (1 - 0.2 * (z - 3.6) / 0.9) + 0.3, z),
        slices=2,
        bevel=0.03,
    )
    for index in range(5):
        x = -1.6 + index * 0.9
        dormer = wall("light", (x, -0.78, 3.66), (0.42, 0.5, 0.56), 0.02)
        panel("window" if index in (1, 3) else "glass", dormer, "front", 0, 3.95, (0.26, 0.38))
    sign("HOTEL", (0.2, -0.35, 4.62), 0.62)
    box("shade", (0.2, -0.3, 4.6), (2.6, 0.06, 0.05), 0.01)
    # Rez-de-chaussée : vitrines, marquise et portier de verre.
    for across in (-1.85, -1.2, 1.2, 1.85):
        panel("window", main, "front", across, 0.55, (0.5, 0.7), 0.12)
    for across in (-1.0, -0.33, 0.33, 1.0):
        panel("window", main, "left", across, 0.55, (0.46, 0.7), 0.12)
    panel("glass", main, "front", 0, 0.52, (0.95, 0.94), 0.12)
    box("emerald", (0.2, -1.5, 1.12), (1.3, 0.9, 0.09), 0.03)
    for x in (-0.36, 0.76):
        cylinder("metal", (x, -1.88, 0.55), 0.03, 1.1, bevel=0)
    box("coral", (0.2, -1.75, 0.015), (0.62, 1.5, 0.03), 0.01)
    for x in (-0.65, 1.05):
        cylinder("shade", (x, -1.45, 0.14), 0.15, 0.28)
        ball("shade", (x, -1.45, 0.48), 0.24)
    for x in (-1.5, 1.9):
        cylinder("light", (x, -1.2, 1.55), 0.018, 0.9, bevel=0).rotation_euler.x = math.radians(35)
        box("emerald" if x < 0 else "light", (x, -1.42, 1.62), (0.02, 0.36, 0.44), 0.005)
    tree(-2.75, -1.85, 1.05)
    tree(2.85, -1.85, 1.05)


def palace():
    plate(8.6, 7.0)
    # Deux ailes, un corps central et sa coupole.
    wings = wall("light", (0, 1.1, 0), (7.0, 2.2, 2.7))
    box("stone", (0, 1.1, 2.76), (7.2, 2.4, 0.14), 0.03)
    windows(wings, "front", 11, 2, (0.32, 0.7), 0.75, 1.15, lit={(0, 1), (2, 0), (9, 1), (8, 0), (1, 1)})
    windows(wings, "left", 3, 2, (0.36, 0.7), 0.75, 1.15, lit={(1, 1), (0, 0)})
    center = wall("light", (0, 0.75, 0), (2.5, 2.6, 3.4))
    box("stone", (0, 0.75, 3.45), (2.7, 2.8, 0.14), 0.03)
    for index in range(4):
        x = -0.9 + index * 0.6
        cylinder("light", (x, -0.78, 1.2), 0.1, 2.2, bevel=0.01)
        box("stone", (x, -0.78, 0.12), (0.28, 0.28, 0.12), 0.015)
        box("stone", (x, -0.78, 2.3), (0.26, 0.26, 0.1), 0.015)
    box("light", (0, -0.75, 2.45), (2.35, 0.5, 0.2), 0.02)
    prism("light", [(-1.2, 0), (1.2, 0), (0, 0.6)], (0, -0.75, 2.55), 0.46, 0.02)
    cylinder("emerald-lamp", (0, -1.0, 2.76), 0.13, 0.04, axis="y", bevel=0.005)
    panel("window", center, "front", 0, 0.75, (1.0, 1.35), 0.06)
    panel("window", center, "left", 0.95, 2.9, (0.4, 0.5))
    cylinder("light", (0, 0.75, 3.75), 0.92, 0.5, bevel=0.03)
    for index in range(10):
        angle = index / 10 * math.tau
        box("window", (math.cos(angle) * 0.91, 0.75 + math.sin(angle) * 0.91, 3.77), (0.06, 0.2, 0.28), 0.01, math.degrees(angle))
    ball("anthracite", (0, 0.75, 4.0), 0.9, (1, 1, 0.86))
    cylinder("light", (0, 0.75, 4.85), 0.14, 0.24, bevel=0.02)
    cylinder("metal", (0, 0.75, 5.2), 0.02, 0.6, bevel=0)
    box("emerald", (0.21, 0.75, 5.36), (0.4, 0.02, 0.22), 0.006)
    for side in (-1, 1):
        prism("anthracite", [(-1.12, 0), (1.12, 0), (0.75, 0.5), (-0.75, 0.5)], (side * 2.5, 1.1, 2.83), 2.0, 0.03)
    # Les marches, le tapis, le bassin et ses cyprès.
    for index in range(3):
        box("stone", (0, -1.25 - index * 0.2, 0.17 - index * 0.055), (2.7 + index * 0.3, 0.5, 0.11), 0.015)
    box("coral", (0, -1.75, 0.05), (0.7, 1.9, 0.03), 0.008)
    for side in (-1, 1):
        box("stone", (side * 2.3, -1.95, 0.05), (1.9, 1.5, 0.12), 0.03)
        box("emerald-lamp", (side * 2.3, -1.95, 0.1), (1.6, 1.2, 0.05), 0.02)
        for x in (1.05, 3.6):
            cylinder("shade", (side * x, -1.2 if x > 3 else -2.7, 0.62), 0.22, 1.15, top=0.02, bevel=0.01, sides=24)
        cylinder("shade", (side * 3.7, -2.7, 0.62), 0.22, 1.15, top=0.02, bevel=0.01, sides=24)


def laurels():
    """Le trophée du guide : une couronne de laurier autour d'une étoile, sur son socle."""
    cylinder("anthracite", (0, 0, 0.2), 1.05, 0.4, bevel=0.05, sides=96)
    cylinder("black", (0, 0, 0.5), 0.78, 0.24, bevel=0.04, sides=96)
    box("metal", (0, -1.03, 0.2), (0.7, 0.05, 0.18), 0.02)
    cylinder("metal", (0, 0, 0.8), 0.07, 0.5)
    ball("metal", (0, 0, 0.72), 0.16)
    radius = 1.18
    middle = 2.2
    for side in (-1, 1):
        for index in range(26):
            angle = math.radians(-88 + index * 5.7)
            ball("metal", (side * math.cos(angle) * radius, 0, middle + math.sin(angle) * radius), 0.04)
        for index in range(10):
            angle = math.radians(-76 + index * 15.2)
            size = 1 - max(0, index - 5) * 0.07
            for lean, reach in ((0.62, 0.17), (-0.62, -0.17)):
                spot = radius + reach
                leaf = ball(
                    "emerald" if index == 9 and reach > 0 else "light" if reach > 0 else "stone",
                    (side * math.cos(angle) * spot, -0.05 if reach > 0 else 0.05, middle + math.sin(angle) * spot),
                    0.25 * size,
                    (0.42, 0.13, 1),
                )
                leaf.rotation_euler.y = side * (-angle + lean)
    points = []
    for index in range(10):
        angle = math.radians(90 + index * 36)
        reach = 0.62 if index % 2 == 0 else 0.27
        points.append((math.cos(angle) * reach, math.sin(angle) * reach))
    prism("emerald", points, (0, 0, middle), 0.2, 0.035)
    cylinder("metal", (0, 0, 1.32), 0.05, 0.7, bevel=0)


PLACES = {
    "home-parents": parents,
    "home-student-room": student_room,
    "home-flatshare": flatshare,
    "home-studio": studio,
    "home-apartment": apartment,
    "home-cottage": cottage,
    "home-house": house,
    "home-penthouse": penthouse,
    "hotel-inn": inn,
    "hotel-grand": grand,
    "hotel-palace": palace,
    "laurels": laurels,
}


def render_place(name, path):
    PLACES[name]()
    if name == "laurels":
        shoot(path, (480, 480), azimuth=18, elevation=8, margin=1.2)
    else:
        shoot(path, (640, 480), azimuth=42, elevation=26)
