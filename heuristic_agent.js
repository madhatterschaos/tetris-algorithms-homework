// Heuristic evaluation function
function evaluateBoard(board) {
    let aggregateHeight = 0;
    let completeLines = 0;
    let holes = 0;
    let bumpiness = 0;
    let columnHeights = new Array(nx).fill(0);

    // Calculate aggregate height and column heights
    for (let x = 0; x < nx; x++) {
        for (let y = 0; y < ny; y++) {
            if (board[x][y] !== 0) {
                columnHeights[x] = ny - y;
                aggregateHeight += columnHeights[x];
                break;
            }
        }
    }

    // Calculate complete lines
    for (let y = 0; y < ny; y++) {
        var complete = true;
        for (let x = 0; x < nx; x++) {
            if (board[x][y] === 0) {
                complete = false;
                break;
            }
        }
        if (complete)
            completeLines++;
    }

    // Calculate holes
    for (let x = 0; x < nx; x++) {
        let blockFound = false;
        for (let y = 0; y < ny; y++) {
            if (board[x][y] !== 0) {
                blockFound = true;
            } else if (blockFound && board[x][y] === 0) {
                holes++;
            }
        }
    }

    // Calculate bumpiness
    for (let x = 0; x < nx - 1; x++) {
        bumpiness += Math.abs(columnHeights[x] - columnHeights[x + 1]);
    }

    // Combine features into a heuristic score
    return -0.51 * aggregateHeight + 0.76 * completeLines - 0.36 * holes - 0.18 * bumpiness;
}

// Function to get height of the current figure
function getFigureLength(block) {
    let state_str = block.toString(2).padStart(16, '0');
    let column_state = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
        let row = state_str.slice(i * 4, (i + 1) * 4);
        for (let j = 0; j < 4; j++) {
            if (row[j] === '1') {
                column_state[j] = 1;
            }
        }
    }
    return column_state.reduce((sum, col) => sum + col, 0);
}

// Function to deep copy the blocks array
function copyBlocks(blocks) {
    let new_blocks = [];
    for (let x = 0; x < nx; x++) {
        new_blocks[x] = [];
        for (let y = 0; y < ny; y++) {
            new_blocks[x][y] = blocks[x][y];
        }
    }
    return new_blocks;
}

// Generate all possible moves for the current piece
function getPossibleMoves(piece) {
    let moves = [];
    // For each rotation of the piece
    for (let dir = 0; dir < 4; dir++) {
        let cur_piece = { ...piece };
        cur_piece.dir = dir;
        let cur_piece_length = getFigureLength(cur_piece.type.blocks[cur_piece.dir]);
        // For each horizontal position
        for (let x = 0; x < nx - cur_piece_length + 1; x++) {
            let y = getDropPosition(cur_piece, x);
            if (y != null) {
                let new_blocks = copyBlocks(blocks);
                eachblock(cur_piece.type, x, y, cur_piece.dir, function(x, y) {
                    new_blocks[x][y] = cur_piece.type;
                });
                moves.push({piece: Object.assign({}, cur_piece), x: x, y: y, board: new_blocks});
            }
        }
    }
    return moves;
}

// Select the best move based on heuristic evaluation
function selectBestMove(piece, board) {
    let moves = getPossibleMoves(piece);
    let bestMove = null;
    let bestScore = -Infinity;
    moves.forEach(move => {
        let score = evaluateBoard(move.board);
        if (score > bestScore) {
            bestScore = score;
            bestMove = move;
        }
    });
    return bestMove;
}

// Function to get the drop position of the piece
function getDropPosition(piece, x) {
    let y = 0;
    while (!occupied(piece.type, x, y + 1, piece.dir)) {
        y++;
    }
    return y;
}

// Beam Part 

function selectBestMoveBeam(piece, next_figure, board, beamWidth = 5, maxTreeDepth = 5) {
    const optimalMove = beamSearch(piece, beamWidth, maxTreeDepth, board, next_figure);
    return optimalMove;
}

function beamSearch(piece, beamWidth, maxTreeDepth, curBoard, nextPiece) {
    const createPriorityQueue = () => {
        const queue = [];
        let lowestScoreIdx = -1;
        let lowestScore = Infinity;
        return {
            add(boardState, initialMove, scoreValue) {
                if (queue.length < beamWidth) {
                    queue.push({board: boardState, firstMove: initialMove, priority: scoreValue});
                    if (scoreValue < lowestScore) {
                        lowestScore = scoreValue;
                        lowestScoreIdx = queue.length - 1;
                    }
                } else if (scoreValue > lowestScore) {
                    queue[lowestScoreIdx] = {board: boardState, firstMove: initialMove, priority: scoreValue};
                    lowestScore = Infinity;
                    lowestScoreIdx = -1;
                    queue.forEach((entry, idx) => {
                        if (entry.priority < lowestScore) {
                            lowestScoreIdx = idx;
                            lowestScore = entry.priority;
                        }
                    });
                }
            },
            getAll() {
                return queue;
            },
            isEmpty() {
                return queue.length === 0;
            }
        };
    };

    const initialQueue = createPriorityQueue();
    const possibleMoves = getPossibleMovesBeam(piece, curBoard);
    possibleMoves.forEach(move => {
        const boardAfterMove = move.board;
        const moveScore = evaluateBoard(boardAfterMove);
        initialQueue.add(boardAfterMove, move, moveScore);
    });
    let currentPieces = [nextPiece];
    let activeQueue = initialQueue.getAll();
    let depth = maxTreeDepth;
    while (--depth) {
        const nextQueue = createPriorityQueue();
        
        activeQueue.forEach(queueItem => {
            const baseScore = queueItem.priority;
            
            currentPieces.forEach(pieceType => {
                const clearedBoard = removeFullLinesBeam(queueItem.board);
                const subsequentMoves = getPossibleMovesBeam(pieceType, clearedBoard);
                
                subsequentMoves.forEach(nextMove => {
                    const resultingBoard = nextMove.board;
                    const combinedScore = evaluateBoard(resultingBoard) + baseScore;
                    nextQueue.add(resultingBoard, queueItem.firstMove, combinedScore);
                });
            });
        });

        if (nextQueue.isEmpty()) {
            break;
        }
        
        activeQueue = nextQueue.getAll();
        currentPieces = [i, j, l, o, s, t, z].map(shape => ({x: 0, y: 0, dir: 0, type: shape}));
    }
    const sortedResults = activeQueue.sort((first, second) => second.priority - first.priority);
    return sortedResults[0].firstMove;
}

function removeFullLinesBeam(board) {
    const duplicatedBoard = board.map(column => [...column]);
    for (let row = ny - 1; row >= 0; row--) {
        const isRowComplete = duplicatedBoard.every((column, colIdx) => {
            return colIdx >= nx || duplicatedBoard[colIdx][row];
        });
        
        if (isRowComplete) {
            for (let upperRow = row; upperRow > 0; upperRow--) {
                for (let col = 0; col < nx; col++) {
                    duplicatedBoard[col][upperRow] = duplicatedBoard[col][upperRow - 1];
                }
            }
            duplicatedBoard.forEach((column, colIdx) => {
                if (colIdx < nx) duplicatedBoard[colIdx][0] = null;
            });
            row++;
        }
    }
    return duplicatedBoard;
}

function getPossibleMovesBeam(piece, board) {
    const allMoves = [];
    const initialX = piece.x;
    const initialY = piece.y;
    for (let rotation = 0; rotation < 4; rotation++) {
        piece.dir = rotation;
        let leftX = initialX;
        while (leftX >= -piece.type.size + 1) {
            const dropY = getDropPositionBeam(piece, leftX, board);
            if (dropY < initialY) break;

            const modifiedBoard = copyBlocks(board);
            eachblock(piece.type, leftX, dropY, piece.dir, (blockX, blockY) => {
                if (blockX >= 0 && blockX < nx && blockY >= 0 && blockY < ny) {
                    modifiedBoard[blockX][blockY] = piece.type;
                }
            });
            allMoves.push({piece: {...piece}, x: leftX, y: dropY, board: modifiedBoard});
            leftX--;
        }
        let rightX = initialX;
        while (rightX < nx) {
            const dropY = getDropPositionBeam(piece, rightX, board);
            if (dropY < initialY) break;

            const modifiedBoard = copyBlocks(board);
            eachblock(piece.type, rightX, dropY, piece.dir, (blockX, blockY) => {
                if (blockX >= 0 && blockX < nx && blockY >= 0 && blockY < ny) {
                    modifiedBoard[blockX][blockY] = piece.type;
                }
            });
            allMoves.push({piece: {...piece}, x: rightX, y: dropY, board: modifiedBoard});
            rightX++;
        }
    }
    return allMoves;
}

function getDropPositionBeam(piece, x, board) {
    let fallDistance = -1;
    while (true) {
        if (occupiedBeam(piece.type, x, fallDistance + 1, piece.dir, board)) {
            break;
        }
        fallDistance++;
    }
    return fallDistance;
}

function occupiedBeam(type, x, y, dir, board) {
    let hasCollision = false;
    eachblock(type, x, y, dir, (blockX, blockY) => {
        const outOfBounds = blockX < 0 || blockX >= nx || blockY < 0 || blockY >= ny;
        const cellOccupied = !outOfBounds && board[blockX][blockY];
        if (outOfBounds || cellOccupied) {
            hasCollision = true;
        }
    });
    
    return hasCollision;
}