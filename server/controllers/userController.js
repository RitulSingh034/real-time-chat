
import User from "../models/User.js";
export const getMyProfile = async (req, res) => {
  try {
    
    const userId = req.user.id;

    
    const user = await User.findById(userId).select("-password");

    
    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    
    return res.status(200).json({
      message: "Profile fetched successfully",
      user,
    });

  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch profile",
      error: error.message,
    });
  }
  
};

// SEARCH USERS
export const searchUsers = async (req, res) => {
  try {
    const search = req.query.search;

    if (!search || !search.trim()) {
      return res.status(400).json({
        message: "Please enter a search term",
      });
    }

    const users = await User.find({
      $or: [
        { username: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ],
      _id: { $ne: req.user.id },
    })
      .select("username email profilePicture")
      .limit(20);

    return res.status(200).json({
      message: "Users found successfully",
      users,
    });

  } catch (error) {
    return res.status(500).json({
      message: "User search failed",
      error: error.message,
    });
  }
};

