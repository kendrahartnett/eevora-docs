export default {
  logging: {
    serverFunctions: false,
    incomingRequests: {
      ignore: [/^\/client\//],
    },
  },
};
