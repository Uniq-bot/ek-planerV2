import { getToolDefinition, type ToolId } from "@/types/tools";
import { SHORTCUT_REGISTRY, formatBindingDisplay } from "@/lib/keyboard/shortcutRegistry";

export type GuideAction = {
  title: string;
  body: string;
  keys?: string;
  toolId?: ToolId;
};

export type Topic = {
  id: string;
  title: string;
  intro: string;
  actions: GuideAction[];
};

function action(title: string, body: string, keys?: string): GuideAction {
  return { title, body, keys };
}

function tool(toolId: ToolId, body: string): GuideAction {
  const definition = getToolDefinition(toolId);
  const binding = SHORTCUT_REGISTRY.find((entry) => entry.toolId === toolId);
  return { toolId, title: definition.name, body, keys: binding && formatBindingDisplay(binding.defaultBinding, false) };
}

export const topics: Topic[] = [
  {
    id: "start", title: "Getting started",
    intro: "Start with the sample apartment or draw your first room on a blank plan.",
    actions: [
      action("Open the editor", "Choose Start drawing or Open editor on the home page. You can work as a guest. The first visit opens Navy Balcony Apartment. Later visits reopen the plan saved in this browser."),
      action("Start a new project", "In 2D Plan, choose File → New Blank Project. Your previous plan stays in File → My Projects. Switching projects clears undo history."),
      action("Draw your first room", "Pick a unit in the bottom bar. In Build, choose Room and click two opposite corners. Select the room to set its size. Choose Door or Window, pick a style and click a wall."),
      action("Add a floor and furniture", "Select the room and enable Add 3D floor surface. Choose a finish, then open Furnish, pick a model and click the plan. Switch to 3D View to inspect the result."),
      action("Rename and save", "In 2D, click the project name, type a new name and press Enter. Edits autosave locally. Check for Saved, or use File → Save Locally. Signing in does not back up your plan online.", "Ctrl+S"),
      action("Manage local projects", "Choose File → My Projects to reopen, duplicate or rename a plan. File → Save As opens a named copy with your current edits. Anyone using this browser profile can see local plans."),
      action("Recover a plan", "If the latest save is unreadable, the editor opens the previous valid version when available. In My Projects, choose Recover previous as copy to inspect an earlier save separately. Clearing site data removes local plans and backups."),
      action("Try a sample", "Open Navy Balcony Apartment or Curve Courtyard House from File and choose Open as new project. Circuit Courtyard House opens in its own tab with separate local storage."),
      action("Generate a house", "Choose File → Build a House. Pick the farmhouse or modern design. Set width, depth, storey height and roof pitch. Choose a porch or balcony, dormer or garage door, and landscaping. Generate the shell, review it, then go back to adjust dimensions or open it as a separate project."),
    ],
  },
  {
    id: "shortcuts", title: "Keyboard shortcuts",
    intro: "These are the default 2D bindings. On Mac, use Command in place of Ctrl. A slash separates alternatives. Press keys marked “then” in quick succession.",
    actions: [
      ...SHORTCUT_REGISTRY.map((entry) => action(entry.action, entry.description, formatBindingDisplay(entry.defaultBinding, false, false))),
      action("Temporary pan", "Hold Space or Ctrl / Command and drag with the left button. You can also drag with the right or middle button.", "Space + drag"),
      action("Extend a selection", "Click another object to add or remove it from your selection.", "Shift + click"),
      action("Constrain direction", "Drag along a single axis or draw a two-point segment at a multiple of 45°.", "Shift"),
      action("Merge walls", "Drag a compatible wall into place and release when the green merge preview appears.", "Alt + drag"),
      action("Nudge objects", "Use the arrows for fine position adjustments to the unlocked selection. Shift and Ctrl / Command use their respective nudge steps.", "Arrow keys"),
      action("Finish a drawing", "Confirm a typed length or finish a path or outline. Use Esc to stop drawing.", "Enter"),
      action("Change opening orientation", "During door placement, cycle swing with R or the arrows. R rotates a free-standing window, sliding door or opening. Snapped openings follow their wall.", "R"),
      action("Edit in 3D", "With an object selected, move, rotate or scale. Openings move along their wall and cannot rotate independently. Delete, undo and redo also work in 3D.", "G / R / S"),
      action("Walk through the model", "Walk with WASD or the arrows, hold Shift to sprint and press Esc to unlock the mouse or leave Walkthrough.", "W A S D"),
    ],
  },
  {
    id: "workspace", title: "2D workspace",
    intro: "Move around the drawing, adjust the display and find tools without changing your plan.",
    actions: [
      tool("pan", "Hold the right or middle mouse button and drag anywhere on the plan, even over an object. A right click without dragging cancels a draft or stops linking lights. With Pan active, left-drag also works. Hold Space or Ctrl / Command for temporary pan."),
      action("Zoom and fit", "Scroll over the point you want to enlarge. Use the + and − controls, choose a percentage from the zoom menu or click the bottom percentage for 100%. Fit to screen centers the plan. Shift+2 frames the selection.", "Shift+1"),
      action("Find a tool or command", "Click the magnifying glass or press Ctrl+K. Search by name, category or shortcut, move through results with ↑ and ↓, then press Enter or click. Press Esc to close. Search for Guides or press ? on the canvas to open the shortcuts.", "Ctrl+K"),
      action("Set units and scale", "Clear the selection and open Properties → Canvas settings. Pick mm, cm, m, ft or in and enter Grid Spacing. The bottom bar shows coordinates, snap indicators and zoom. The rulers and scale bar follow your units."),
      action("Control snapping", "Toggle Snap in the bottom bar or press N. In Properties, choose grid, endpoints, walls and alignment guides individually. Watch the green endpoint marker and dashed guides as you draw.", "N"),
      action("Simplify the view", "Toggle Grid and Rulers below the canvas. Click the unit at the ruler intersection to hide rulers. In Properties, toggle Room Names, Room Areas, Wall Lengths or 2D floor textures and choose a canvas tone. Selecting a floor previews its finish even with textures off."),
      action("Make more space", "Collapse either sidebar or drag its divider. Double-click the divider to reset. With it focused, use ← or → to resize, Shift for larger steps, Home or End for the limits and Enter to reset. On narrow screens, open Tools or Inspector above the plan."),
      action("Use Free Placement", "Toggle this in the toolbar to bypass automatic stair alignment and terrace placement and allow intentional overlaps in 3D. Review any placement warnings. Use Snap separately for drafting guides."),
    ],
  },
  {
    id: "edit", title: "Selection and editing",
    intro: "Use Select to work with existing objects and Properties to make exact changes.",
    actions: [
      tool("select", "Click an object, Shift-click to toggle more, or drag a selection box from empty space. Hold Shift to extend the selection. Click empty space or press Esc to clear it. Ctrl+A selects visible, unlocked items on this floor."),
      action("Move, resize or rotate", "Drag the selection to move it. Hold Shift for a straight move. Use the available corner, side or rotation handles, or edit position, dimensions, elevation and angle in Properties. Drag toward an edge to pan while moving an object."),
      action("Copy, cut and paste", "Use Ctrl+C or Ctrl+X, then Ctrl+V to place an offset copy from the editor clipboard. Use Ctrl+D or the duplicate button to copy in one step. Use Delete or Backspace to remove unlocked selections."),
      action("Group or ungroup", "Select two or more unlocked objects and press Ctrl+G. Click a group member to select the group. Press Ctrl+Shift+G with the group selected to separate the objects."),
      action("Protect an object", "Use the lock in Properties or Ctrl+Shift+L to toggle the selection lock. Use the eye to hide an object. Undo immediately to restore a hidden object. Layer locks protect all objects on a layer."),
      action("Edit several items", "Select multiple objects to move them to a layer or delete them together. Select walls together to set a shared length, thickness, height or base elevation. Locked walls are excluded from dimension changes."),
      action("Undo or redo", "Use the toolbar arrows or Ctrl+Z to undo and Ctrl+Shift+Z or Ctrl+Y to redo. History applies to edits in the open session. Opening another project clears that history."),
    ],
  },
  {
    id: "structure", title: "Walls and rooms",
    intro: "Build the enclosure first, then refine its geometry, materials and usable area.",
    actions: [
      tool("wall", "In Build → Structure, click a start point and successive end points. Aim the pointer, type a length in the current unit and press Enter for an exact segment. Backspace corrects digits. Hold Shift for 45° increments. Press Esc or right-click to stop the chain."),
      tool("room", "Click opposite corners to create a rectangle with four walls. Select the room or an enclosed space and drag its handles. In Properties, enter width, depth or area in m², choose which dimensions to adjust and a fixed corner, then Apply size. Shared walls affect neighboring rooms."),
      action("Adjust wall joins", "Drag end handles to move a junction. Use Keep exact endpoints to retain precise ends or Split at intersections to divide a crossing wall. Alt-drag compatible straight walls until the green preview appears, then release to merge."),
      action("Read wall totals", "Draw or select walls to see centerline lengths. Segment follows the pointer and Chain includes the current run. Floor and All floors count walls across layers, including hidden walls, without deducting openings. Curves use arc length. Use Room size for inside perimeter and area."),
      action("Draw a curve", "Select a wall without openings and drag the center diamond. Properties reports the chord and the length along the curve. Add windows or doors after shaping the wall."),
      action("Choose a wall finish", "New plain walls are white. Clear the selection to change Wall defaults for future walls. Select one wall for its material, thickness and finish. Search or filter textures, choose Plain to clear the texture, and adjust repeat size, roughness and color tint."),
      tool("rectangle", "Under Build → Drafting & structure, click two corners to mark a rectangular element. Select it to set size and position."),
      tool("line", "Press L or search for Line. Pick the start and end points or type a length and press Enter."),
      tool("column", "Click to place a pillar. In Properties, choose a round or square section and adjust the dimensions, height and column finish."),
      tool("beam", "Choose two points for the span. Select the beam to set its dimensions, rotation and elevation."),
    ],
  },
  {
    id: "openings", title: "Doors and windows",
    intro: "In Build → Openings, choose a style and place it on a wall long enough for the opening.",
    actions: [
      tool("door", "Filter or search the door catalog and choose a model. Use R or the arrow keys to cycle hinge side and swing before placing. Change Door Swing Direction later in Properties."),
      tool("window", "Choose a window by shape or search by name. Click its wall, then use Properties to change the style, width, height and sill. Repeat placement or choose Select to finish."),
      action("Change a window frame", "Select the window in 2D or 3D. Under Frame color, click the swatch or enter a six-digit hex value such as #305A73 and press Enter. Reset restores the style’s frame color. Plain windows start with black frames."),
      tool("sliding-door", "Click a wall for a sliding glass door. Change the opening size in Properties and preview the panels with Doors open in 3D."),
      tool("opening", "Click a wall to make a pass-through. Set its width, height and sill to control the cut."),
      action("Move an opening", "Drag with wall snapping on to reposition or attach to another wall. A hosted opening follows its wall. Moving it off the wall or editing its free X or Y position detaches it. Reattach it to see a cut in 3D."),
    ],
  },
  {
    id: "floors", title: "Floors and stairs",
    intro: "A floor level holds your objects. A floor surface supplies the finish inside a room.",
    actions: [
      action("Create a level", "Open the floor menu beside the project name. Add a floor, name it and pick a base level. Duplicate entire floor copies the structure without furniture. Walls only copies the layout. Structural slab only starts an empty level on the footprint below."),
      action("Switch or remove floors", "Select a level from the floor menu. A faint outline of the closest lower level helps align the structure. To remove a level, choose Delete floor, review what will change and confirm. Undo restores it."),
      action("Set level dimensions", "In Floor settings, rename the level and set floor-to-floor height, ceiling height, slab thickness and perimeter inset. Ceiling finish applies to the underside of the floor above when one exists."),
      action("Generate surfaces", "Enable Auto floor from walls in Canvas settings for enclosed spaces on the active level. For one room, select it and toggle Add 3D floor surface. Pick a texture in Properties."),
      tool("floor-box", "Open Build → Floor → Rectangle. Click inside a room, then click the opposite corner. The finish stops at the inner wall faces."),
      tool("floor-pen", "Choose Draw outline. Click corners without crossing the outline, then click the green starting point or press Enter. Draw a smaller region on a floor for a different finish. Drag an edge diamond to curve a manual floor."),
      tool("stairs", "Select a stair style or open the designer. Set From and To levels, creating the upper level if needed. Choose the footprint, direction and wall alignment. Place the configured stair with a click, or use two corners for a basic flight."),
      action("Refine a staircase", "Set risers, going, landings, rotation, rails and finish. For a spiral or helical stair, adjust radius, turns and tread thickness. Check the preview. Set automatic slab opening, shape and clearance or adjust the opening manually. Resolve warnings before placing."),
    ],
  },
  {
    id: "site", title: "Roof and outdoors",
    intro: "Use Build → Roof & outdoor for the building exterior and Landscape catalog for the site.",
    actions: [
      tool("slab-box", "Open Build → Structure → Slab. Draw between two opposite corners; the slab is not clipped to walls. It starts at the selected floor level. In Properties, choose Above ceiling for a canopy or set its top elevation and thickness manually."),
      tool("slab-pen", "Trace an irregular free slab; click the first corner or press Enter. Select the slab to resize width and depth separately or rotate the complete shape. Enclosed walls and stair openings stay clear automatically as the slab elevation changes, even without a floor finish."),
      tool("roof-box", "Choose Rectangle and click opposite corners. Select the roof to choose a style, pitch, ridge direction, overhang and finish. Match nearby wall height or set the eave height yourself. Set roof and edge colors separately."),
      tool("roof-pen", "Choose Draw outline and click each roof corner. Close at the start or press Enter. Drag vertices to reshape it or use Fit outline to walls."),
      tool("terrace-box", "Choose Rectangle and click opposite corners. In Properties choose Balcony or Terrace, adjust elevation and thickness, and choose a floor finish."),
      tool("terrace-pen", "Choose Draw outline to trace a custom balcony or terrace. Close at the first corner or press Enter. Choose railing style, height and color, then toggle individual numbered edges."),
      tool("fence", "Choose a style and click successive posts. Press Enter to end an open path or click the first post to close it. Gates use two points. Drag vertices to adjust the path and edit length, height, post spacing, thickness, color or gate opening angle."),
      tool("tree", "Choose Trees and click to place each tree. Select one to adjust its size and position."),
      tool("plant", "Choose Plants and click in the plan to add greenery. Use Properties to adjust the footprint and elevation."),
      tool("outdoor-furniture", "Click to place a garden item. For specific models, browse Outdoor in Furnish."),
      tool("path", "Click each turn of the walkway. Press Enter or double-click the end to finish the path."),
    ],
  },
  {
    id: "furnish", title: "Furniture and lighting",
    intro: "Place furniture from Furnish and use Annotate → Electrical catalog for fixtures and controls.",
    actions: [
      tool("furniture-asset", "Open the furniture catalog, filter by room or search for a model. Choose Add and wait for it to load, then click to place copies. F reuses the selected model. Select an item to see its name, resize it, change its shape or rotate it."),
      tool("light", "Choose a light point or a lighting model and click where it belongs. Ceiling fixtures use the floor’s ceiling level. Set the height or elevation where available."),
      tool("switch", "Place a switch by a wall. Select it and check the lights under Controlled lights, or choose Link lights on canvas and click highlighted lights to link or unlink. Choose Done or right-click. Unlink a light before assigning it to another switch."),
      tool("outlet", "Select the required outlet or service symbol, then click on the plan. Use wall snapping to align wall-mounted points and Properties to set their elevation."),
      tool("electrical-symbol", "Place a distribution board. Under Circuits on this board, name a new circuit, expand it and choose Add fixtures. Search all fixtures or filter to lights, then add or move a point. Remove members without deleting the fixtures, or remove an empty circuit."),
      action("Trace and test connections", "Select a switch, light or board to see its connections. Dashed lines show control or circuit membership. Choose Try breakers in 3D or open Lights & power to toggle the supply, boards, circuits and switches."),
    ],
  },
  {
    id: "measure", title: "Measurements and layers",
    intro: "Document the layout, manage drawing visibility and compare usable space.",
    actions: [
      tool("aligned-dimension", "In Build → Drafting & structure, click two endpoints. The label follows the measured line, including diagonals. With endpoint snapping enabled, dimensions on wall endpoints follow edits to those endpoints. Select the dimension to set its offset."),
      tool("linear-dimension", "In Annotate, click two endpoints for a measurement with horizontal text. Use the unit buttons to change how lengths display."),
      tool("area-measurement", "Mark the corners of a polygon. Click the start, double-click the last point or press Enter to display the enclosed area and perimeter. Metric lengths use square meters and imperial lengths use square feet for area."),
      tool("perimeter-measurement", "Click points along the boundary. Return to the start for a closed perimeter, or press Enter to finish an open run."),
      tool("text", "Click the plan to place a note. Enter Label Text in Properties and adjust font size and text color. Use Select to move it."),
      action("Organize layers", "Open Layers to add a layer, rename it with the pencil or double-click, and toggle visibility or locking. Change an object’s Layer in Properties or use Move all to Layer for a selection. The trash button clears unlocked contents across all floors after confirmation."),
      action("Review areas", "Open Areas and select This floor or All floors. Compare the area inside wall faces with the remaining area after interior partitions and floor openings. Draft outlines are listed separately. Choose View floor to switch levels, then click a room row to resize it. For labels, enable Room Areas and the room’s Show Area option."),
    ],
  },
  {
    id: "reference", title: "Reference images and plots",
    intro: "Trace a measured drawing or land boundary at a known scale.",
    actions: [
      action("Import a reference", "In 2D, use File → Import Plan Reference Image. Choose a flat image, set the length unit and select a scale method. Check the preview dimensions before Import to scale. An estimate can be calibrated later."),
      action("Scale by plot area", "Enter the total in ft², m² or aana, or use the mixed Ropani + aana fields. Click boundary corners in order and drag points to refine them. Clear the boundary to use the entire image."),
      action("Use a known distance", "With Two points, mark both ends of a known span and enter its length. You can also set the full image width or enter paper width and drawing scale, such as 1:100 or 1 in = 20 ft."),
      action("Adjust the reference", "Choose File → Scale and Adjust Reference Image to edit calibration, origin, opacity or visibility. Drag the image with Select. Shift-drag starts a selection box over it. Hide or remove it in Layers, or select it and press Delete. File also lets you replace it."),
      tool("plot", "In Build → Drafting & structure, trace corners or use the reference outline. Use Undo corner to correct a point. After at least three corners, click the first, press Enter or choose Lock plot. Cancel abandons the draft."),
      action("Resize a plot", "Drag a square handle to scale from the opposite corner. In Properties, change width, depth, side length or area to scale proportionally from the center. Press Enter to apply or Esc to cancel. The plot lives on the Dimensions layer."),
    ],
  },
  {
    id: "viewer", title: "3D view and walkthrough",
    intro: "Switch to 3D View to inspect the plan from outside or at eye level.",
    actions: [
      action("Orbit and navigate", "Left-drag on empty space to orbit, right-drag to pan and scroll to zoom. Choose Perspective, Top, Front or North in the camera menu. Click the compass to face north or use Reset camera view."),
      action("Focus and reveal", "Focus on a room, a floor or all floors. In Visibility, toggle individual floors, floor surfaces, ceilings, roofs and ground platform. Try Full walls, Cutaway or Low. Toggle Furniture, Labels and Doors open in the bottom toolbar."),
      action("Edit a 3D object", "Select an object and drag the colored handles or type position and size in metres and rotation in degrees. Use G to move, R to rotate or S to scale. For an opening, edit distance along its wall, sill, width and height. Use the trash button or Delete to remove it. Close the panel with ×."),
      action("Compare lighting", "Choose Day, Golden or Night. Use Lights & power to test switches and breakers. Exit Sun Study first to see artificial lights."),
      action("Study the sun", "Open Sun Study. Choose a time preset or set the date and local time. Set latitude, longitude, UTC offset and true north. To preview nearby shadows, pick a side and height and choose Add neighbor building. Select that volume to adjust or delete it."),
      action("Keep a viewpoint", "Choose Save view to store the camera and display options locally for this project. Open Saved views to restore one. The More menu lets you focus the whole plan, reset viewer options or clear saved views."),
      action("Walk through the plan", "Choose Walkthrough and a floor. Move with WASD or the arrows, hold Shift to sprint and drag to look. Lock the mouse for hands-free turning. Aim the crosshair and click to select an item or operate a linked switch. Delete removes an unlocked selection. Esc releases the mouse, then exits to Orbit."),
    ],
  },
  {
    id: "files", title: "Accounts, sharing and export",
    intro: "The working plan is local to this browser. Sharing sends a separate copy.",
    actions: [
      action("Manage an account", "Use Sign up to create a client account, or Sign in with your existing email and password. Sign out from the account controls when finished. Guest drawing and reference import work without signing in."),
      action("Open a project file", "Sign in and choose File → Import Project JSON in 2D. Select an EK Planner JSON file. Each import opens a separate local copy. Use an image reference instead for scans or photos."),
      action("Send a plan as a client", "Choose Share, enter an existing architect’s EK Planner email and choose Send plan. The snapshot includes the attached reference image. Send another copy to share later changes."),
      action("Open a client plan as an architect", "Open Shared plans, check the sender and date, choose Open, then confirm Open editable copy. Your edits stay in your browser and the client keeps the original."),
      action("Export as an architect", "Choose Export → Export Project as JSON for an editable backup. In 2D, fit the plan and use Export Canvas as PNG for an image. In 3D, use Screenshot or Render for a higher-resolution PNG. The house builder also offers JSON downloads."),
    ],
  },
];
