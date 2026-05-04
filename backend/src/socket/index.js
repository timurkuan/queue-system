function setupSocket(io) {
  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    socket.on('join_department', (deptId) => {
      socket.join(`dept_${deptId}`);
    });

    socket.on('join_board', () => {
      socket.join('board');
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });
}

module.exports = setupSocket;
