--[[
Print a passive tree's node layout as JSON on stdout, for scripts/dossier-tree.mjs.

    luajit scripts/dossier-tree-layout.lua <PoB src>/TreeData/<version>

Reads only PoB's tree.lua, so it needs no PoB runtime. Positions use PoB's own
formula from Classes/PassiveTree.lua. Icons are NOT resolved here: each node's
icon paths are printed and scripts/dossier-tree.mjs looks them up in the suite's
fork of GGG's skilltree-export (reference_data/skilltree), the art GGG publishes
for exactly this use (legal_considerations.md). Ported from upstream
ianderse/pob-mcp #35, which drew icons from PoB's local copies instead.
]]

local json = require("dkjson")

local treeDir = ...
assert(treeDir, "usage: dossier-tree-layout.lua <TreeData/version directory>")

local tree = dofile(treeDir .. "/tree.lua")

-- PassiveTreeClass:CalcOrbitAngles. Orbits of 16 and 40 nodes are not evenly
-- spaced, so 360 * i / n would put nodes in the wrong place.
local function orbitAngles(nodesInOrbit)
	local angles
	if nodesInOrbit == 16 then
		angles = { 0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330 }
	elseif nodesInOrbit == 40 then
		angles = { 0, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 135, 140, 150, 160, 170, 180, 190, 200, 210, 220, 225, 230, 240, 250, 260, 270, 280, 290, 300, 310, 315, 320, 330, 340, 350 }
	else
		angles = {}
		for i = 0, nodesInOrbit do
			angles[i + 1] = 360 * i / nodesInOrbit
		end
	end
	for i, degrees in ipairs(angles) do
		angles[i] = math.rad(degrees)
	end
	return angles
end

local anglesByOrbit = {}
-- Trees before 3.17 carry no orbit constants; PassiveTree.lua falls back to these.
local skillsPerOrbit = tree.constants.skillsPerOrbit or { 1, 6, 12, 12, 40 }
for orbit, count in ipairs(skillsPerOrbit) do
	anglesByOrbit[orbit] = orbitAngles(count)
end
local radii = tree.constants.orbitRadii or { 0, 82, 162, 335, 493 }

local function kindOf(node)
	if node.isKeystone then return "keystone" end
	if node.isMastery then return "mastery" end
	if node.isNotable then return "notable" end
	if node.isJewelSocket then return "jewel" end
	return "small"
end

local nodes = {}
for id, node in pairs(tree.nodes) do
	local group = node.group and tree.groups[node.group]
	local angles = node.orbit and anglesByOrbit[node.orbit + 1]
	local angle = angles and node.orbitIndex and angles[node.orbitIndex + 1]
	if group and angle then
		local radius = radii[node.orbit + 1]
		local kind = kindOf(node)
		local out = {}
		for i, target in ipairs(node.out or {}) do
			out[i] = tostring(target)
		end
		nodes[#nodes + 1] = {
			id = tostring(id),
			x = group.x + math.sin(angle) * radius,
			y = group.y - math.cos(angle) * radius,
			name = node.name,
			kind = kind,
			ascendancyName = node.ascendancyName,
			isAscendancyStart = node.isAscendancyStart or nil,
			out = out,
			icon = node.icon,
			activeIcon = node.activeIcon,
		}
	end
end

local classes = {}
for i, class in ipairs(tree.classes) do
	local ascendancies = {}
	for j, ascendancy in ipairs(class.ascendancies or {}) do
		ascendancies[j] = { id = ascendancy.id, name = ascendancy.name }
	end
	classes[i] = { name = class.name, ascendancies = ascendancies }
end

io.write(json.encode({ classes = classes, nodes = nodes }))
