import { createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { BoardCircuit } from "@/types/objects";
import { isCircuitPoint, isDistributionBoard, resolveBoardCircuits, type DistributionBoard } from "./boardCircuits";

function editableBoard(id: string) {
  const { project } = useProjectStore.getState();
  const board = project.objects.find((object) => object.id === id);
  if (!board || !isDistributionBoard(board) || board.locked ||
      project.layers.find((layer) => layer.id === board.layerId)?.locked ||
      (board.floorId ?? project.activeFloorId) !== project.activeFloorId) return;
  return { project, board };
}

function save(board: DistributionBoard, boardCircuits: BoardCircuit[], label: string) {
  const command = createUpdateObjectsCommand([{
    id: board.id,
    before: { boardCircuits: board.boardCircuits },
    after: { boardCircuits },
  }], label);
  useHistoryStore.getState().executeCommand({ ...command, coalesceKey: undefined });
}

export function addBoardCircuit(boardId: string, input: string) {
  const result = editableBoard(boardId);
  const name = input.trim();
  if (!result || !name || name.length > 60) return false;
  const { board } = result;
  const circuits = board.boardCircuits ?? [];
  if (circuits.some((circuit) => circuit.name.toLowerCase() === name.toLowerCase())) return false;
  save(board, [...circuits, { name, pointIds: [] }], "Add planning circuit");
  return true;
}

export function removeBoardCircuit(boardId: string, name: string) {
  const result = editableBoard(boardId);
  if (!result?.board.boardCircuits?.some((circuit) => circuit.name === name)) return;
  save(result.board, result.board.boardCircuits.filter((circuit) => circuit.name !== name), "Remove planning circuit");
}

export function assignBoardPoint(boardId: string, pointId: string, name: string | null) {
  const result = editableBoard(boardId);
  if (!result) return;
  const { project, board } = result;
  const point = project.objects.find((object) => object.id === pointId);
  const circuits = board.boardCircuits ?? [];
  if (!point || !isCircuitPoint(point) || (point.floorId ?? project.activeFloorId) !== project.activeFloorId ||
      (name !== null && !circuits.some((circuit) => circuit.name === name))) return;
  const current = resolveBoardCircuits(project.objects, project.activeFloorId).get(pointId);
  if ((current && current.board.id !== boardId) || (current?.circuit ?? null) === name) return;
  save(board, circuits.map((circuit) => ({
    ...circuit,
    pointIds: [...circuit.pointIds.filter((id) => id !== pointId), ...(circuit.name === name ? [pointId] : [])],
  })), name === null ? "Unassign electrical point" : "Assign electrical point to circuit");
}
